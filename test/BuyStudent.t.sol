// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {CFactory} from "../contracts/CFactory.sol";
import {Classroom} from "../contracts/Classroom.sol";
import {RAMToken} from "../contracts/RAMToken.sol";

contract BuyStudentTest is Test {
    uint128 private constant LEVEL_1_RATE = 1e16; // 0.01 RAM/s
    uint128 private constant LEVEL_2_RATE = 3e16;
    uint128 private constant LEVEL_3_RATE = 8e16;
    uint256 private constant ONE_RAM = 1e18;

    RAMToken private token;
    CFactory private factory;
    address private player = address(0xA11CE);
    address private stranger = address(0xB0B);
    Classroom private room;

    event PurchasedStudent(address indexed player, address classroom, uint256 level);

    function setUp() public {
        token = new RAMToken();
        uint128[] memory rates = new uint128[](3);
        rates[0] = LEVEL_1_RATE;
        rates[1] = LEVEL_2_RATE;
        rates[2] = LEVEL_3_RATE;
        factory = new CFactory(address(token), rates);
        token.setTrustedFactory(address(factory));

        vm.prank(player);
        room = Classroom(factory.createClassroom());
    }

    function _mintRamViaClaim(uint256 secondsElapsed) internal {
        vm.warp(block.timestamp + secondsElapsed);
        vm.prank(player);
        factory.claimRewards(address(room));
    }

    function test_InitializeSetsLevel1PriceInSmallestUnits() public view {
        assertEq(room.studentsPrice(1), ONE_RAM);
        assertEq(room.studentsPrice(0), 0);
        assertEq(room.studentsPrice(2), 0);
        assertEq(room.studentsPrice(3), 0);
    }

    function test_BuyStudentBurnsRamUpdatesRateAccruesRewardsAndEmitsEvent() public {
        // 2 initial level-1 students produce 0.02 RAM/s -> 100s = 2 RAM
        _mintRamViaClaim(100);
        assertEq(token.balanceOf(player), 2 * ONE_RAM);

        // Advance 50s before purchase -> 1 RAM pending at old rate (0.02 RAM/s)
        vm.warp(block.timestamp + 50);

        vm.startPrank(player);
        token.approve(address(room), ONE_RAM);

        vm.expectEmit(true, false, false, true, address(room));
        emit PurchasedStudent(player, address(room), 1);
        factory.buyStudent(address(room), 1);
        vm.stopPrank();

        assertEq(room.studentsByLevel(1), 3);
        assertEq(room.productionRate(), uint256(LEVEL_1_RATE) * 3);
        assertEq(token.balanceOf(player), ONE_RAM);
        assertEq(token.balanceOf(address(room)), 0);
        assertEq(token.totalSupply(), ONE_RAM);

        // Rewards accumulated before purchase stay at old rate; subsequent 10s accrue at new rate (0.03 RAM/s)
        assertEq(room.pendingRewards(), ONE_RAM);
        vm.warp(block.timestamp + 10);
        assertEq(room.pendingRewards(), ONE_RAM + uint256(LEVEL_1_RATE) * 3 * 10);
    }

    function test_BuyStudentRevertsWhenCalledDirectlyOnClassroom() public {
        _mintRamViaClaim(100);
        vm.startPrank(player);
        token.approve(address(room), ONE_RAM);
        vm.expectRevert("Apenas a Fabrica pode realizar essa operacao");
        room.buyStudent(1);
        vm.stopPrank();
    }

    function test_BuyStudentRevertsWhenCallerIsNotOwner() public {
        _mintRamViaClaim(100);
        vm.prank(player);
        token.approve(address(room), ONE_RAM);

        vm.prank(stranger);
        vm.expectRevert("Voce nao eh o dono da sala...");
        factory.buyStudent(address(room), 1);
    }

    function test_BuyStudentRevertsForUnregisteredClassroom() public {
        vm.prank(player);
        vm.expectRevert("Sala nao registrada");
        factory.buyStudent(address(0xDEAD), 1);
    }

    function test_BuyStudentRevertsForLevelsOtherThanOne() public {
        _mintRamViaClaim(100);
        vm.startPrank(player);
        token.approve(address(room), 2 * ONE_RAM);

        vm.expectRevert("Apenas estudantes de nivel 1 podem ser comprados");
        factory.buyStudent(address(room), 0);

        vm.expectRevert("Apenas estudantes de nivel 1 podem ser comprados");
        factory.buyStudent(address(room), 2);

        vm.expectRevert("Apenas estudantes de nivel 1 podem ser comprados");
        factory.buyStudent(address(room), 3);
        vm.stopPrank();
    }

    function test_BuyStudentRevertsWhenBalanceIsInsufficient() public {
        // 10s -> 0.2 RAM (< 1 RAM)
        _mintRamViaClaim(10);
        vm.startPrank(player);
        token.approve(address(room), ONE_RAM);
        vm.expectRevert("Saldo insuficiente");
        factory.buyStudent(address(room), 1);
        vm.stopPrank();
    }

    function test_BuyStudentRevertsWhenAllowanceIsInsufficient() public {
        _mintRamViaClaim(100);
        vm.prank(player);
        vm.expectRevert("Allowance insuficiente: faca approve no RAMToken antes");
        factory.buyStudent(address(room), 1);
    }
}
