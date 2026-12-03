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
    Classroom private room;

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

    function test_BuyStudentBurnsRamAndAccruesRewardsAtEachRate() public {
        // 2 initial level-1 students produce 0.02 RAM/s -> 100s = 2 RAM
        _mintRamViaClaim(100);
        assertEq(token.balanceOf(player), 2 * ONE_RAM);

        // Advance 50s before purchase -> 1 RAM pending at old rate (0.02 RAM/s)
        vm.warp(block.timestamp + 50);

        vm.startPrank(player);
        token.approve(address(room), ONE_RAM);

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
}
