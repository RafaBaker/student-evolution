// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {Classroom} from "../contracts/Classroom.sol";
import {IClassroomFactory} from "../contracts/IClassroomFactory.sol";
import {IRAMToken} from "../contracts/IRAMToken.sol";

contract ClassroomTest is Test {
    address private constant PLAYER = address(0xA11CE);
    address private constant FACTORY = address(0xFAC);
    address private constant TOKEN = address(0xBEEF);
    uint128 private constant LEVEL_1_RATE = 1 ether;
    uint128 private constant LEVEL_2_RATE = 3 ether;
    uint256 private constant ONE_RAM = 1e18;

    Classroom private implementation;
    Classroom private classroom;

    function setUp() public {
        implementation = new Classroom();
        // The mock token needs code for calls without a return value.
        vm.etch(TOKEN, hex"00");
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.decimals, ()), abi.encode(uint8(18)));
        vm.mockCall(FACTORY, abi.encodeCall(IClassroomFactory.productionRates, (1)), abi.encode(LEVEL_1_RATE));
        vm.mockCall(FACTORY, abi.encodeCall(IClassroomFactory.productionRates, (2)), abi.encode(LEVEL_2_RATE));
        classroom = _createClassroom(1, 2);
    }

    function test_InitializeSetsOwnerFactoryTokenAndInitialState() public view {
        assertEq(classroom.owner(), PLAYER);
        assertEq(classroom.factory(), FACTORY);
        assertEq(address(classroom.ramToken()), TOKEN);
        assertEq(classroom.studentsByLevel(1), 2);
        assertEq(classroom.studentsByLevel(2), 0);
        assertEq(classroom.studentsPrice(1), ONE_RAM);
        assertEq(classroom.studentsPrice(0), 0);
        assertEq(classroom.studentsPrice(2), 0);
        assertEq(classroom.studentsPrice(3), 0);
        assertEq(classroom.productionRate(), 2 * LEVEL_1_RATE);
        assertEq(classroom.productionMultiplier(), 100);
        assertEq(classroom.pendingRewards(), 0);
    }

    function test_InitializeRevertsOnImplementation() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        implementation.initialize(PLAYER, TOKEN, 1, 2);
    }

    function test_InitializeRevertsOnAlreadyInitializedClone() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        vm.prank(FACTORY);
        classroom.initialize(PLAYER, TOKEN, 1, 2);
    }

    function test_MergeStudentsCombinesStudentsAndEmitsEvent() public {
        vm.expectEmit(true, false, false, true, address(classroom));
        emit Classroom.StudentsMerged(PLAYER, 1, 2);
        vm.prank(FACTORY);
        classroom.mergeStudents(1);

        assertEq(classroom.studentsByLevel(1), 0);
        assertEq(classroom.studentsByLevel(2), 1);
        assertEq(classroom.productionRate(), LEVEL_2_RATE);
    }

    function test_MergeStudentsRevertsWhenCallerIsNotFactory() public {
        vm.expectRevert("Apenas a Fabrica pode realizar essa operacao");
        vm.prank(PLAYER);
        classroom.mergeStudents(1);
    }

    function test_MergeStudentsRevertsWithFewerThanTwoStudents() public {
        Classroom singleStudentClassroom = _createClassroom(1, 1);

        vm.expectRevert("Precisa de mais de dois alunos de mesmo nivel");
        vm.prank(FACTORY);
        singleStudentClassroom.mergeStudents(1);
    }

    function test_MergeStudentsRevertsAtMaximumLevel() public {
        Classroom highestLevelClassroom = _createClassroom(2, 2);
        vm.mockCall(FACTORY, abi.encodeCall(IClassroomFactory.productionRates, (3)), abi.encode(uint128(0)));

        vm.expectRevert("Nivel maximo atingido");
        vm.prank(FACTORY);
        highestLevelClassroom.mergeStudents(2);
    }

    function test_BuyStudentChargesOwnerAndEmitsEvent() public {
        bytes memory transfer = _mockStudentPayment(true);
        bytes memory burn = abi.encodeCall(IRAMToken.burn, (ONE_RAM));
        vm.mockCall(TOKEN, burn, bytes(""));
        vm.expectCall(TOKEN, transfer);
        vm.expectCall(TOKEN, burn);

        vm.expectEmit(true, false, false, true, address(classroom));
        emit Classroom.PurchasedStudent(PLAYER, address(classroom), 1);
        vm.prank(FACTORY);
        classroom.buyStudent(1);

        assertEq(classroom.studentsByLevel(1), 3);
        assertEq(classroom.productionRate(), 3 * LEVEL_1_RATE);
    }

    function test_BuyStudentRevertsWhenCallerIsNotFactory() public {
        vm.expectRevert("Apenas a Fabrica pode realizar essa operacao");
        vm.prank(PLAYER);
        classroom.buyStudent(1);
    }

    function testFuzz_BuyStudentRevertsForLevelsOtherThanOne(uint8 level) public {
        vm.assume(level != 1);
        vm.expectRevert("Apenas estudantes de nivel 1 podem ser comprados");
        vm.prank(FACTORY);
        classroom.buyStudent(level);
    }

    function test_BuyStudentRevertsWhenProductionRateIsZero() public {
        vm.mockCall(FACTORY, abi.encodeCall(IClassroomFactory.productionRates, (1)), abi.encode(uint128(0)));

        vm.expectRevert("Nivel invalido");
        vm.prank(FACTORY);
        classroom.buyStudent(1);
    }

    function test_BuyStudentRevertsWhenBalanceIsInsufficient() public {
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.balanceOf, (PLAYER)), abi.encode(ONE_RAM - 1));

        vm.expectRevert("Saldo insuficiente");
        vm.prank(FACTORY);
        classroom.buyStudent(1);
    }

    function test_BuyStudentRevertsWhenAllowanceIsInsufficient() public {
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.balanceOf, (PLAYER)), abi.encode(ONE_RAM));
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.allowance, (PLAYER, address(classroom))), abi.encode(uint256(0)));

        vm.expectRevert("Allowance insuficiente: faca approve no RAMToken antes");
        vm.prank(FACTORY);
        classroom.buyStudent(1);
    }

    function test_BuyStudentRevertsWhenTransferFromReturnsFalse() public {
        _mockStudentPayment(false);

        vm.expectRevert("Nao foi possivel transferir os RAM's para a sala");
        vm.prank(FACTORY);
        classroom.buyStudent(1);

        assertEq(classroom.studentsByLevel(1), 2);
        assertEq(classroom.productionRate(), 2 * LEVEL_1_RATE);
    }

    function test_UpgradeClassroomEmitsEventAndBurnsPrice() public {
        bytes memory burn = abi.encodeCall(IRAMToken.burn, (10 * ONE_RAM));
        vm.mockCall(TOKEN, burn, bytes(""));
        vm.expectCall(TOKEN, burn);

        vm.expectEmit(true, false, false, true, address(classroom));
        emit Classroom.ClassroomUpgraded(PLAYER, 150);
        vm.prank(FACTORY);
        classroom.upgradeClassroom();

        assertEq(classroom.productionMultiplier(), 150);
        assertEq(classroom.effectiveProductionRate(), 3 * LEVEL_1_RATE);
    }

    function test_UpgradeClassroomRevertsWhenCallerIsNotFactory() public {
        vm.expectRevert("Apenas a Fabrica pode realizar essa operacao");
        vm.prank(PLAYER);
        classroom.upgradeClassroom();
    }

    function test_ClaimRewardsIssuesAccruedAmountToOwner() public {
        vm.warp(block.timestamp + 5);
        uint256 expectedRewards = 10 * LEVEL_1_RATE;
        bytes memory issue = abi.encodeCall(IRAMToken.issueToken, (PLAYER, expectedRewards));
        vm.mockCall(TOKEN, issue, bytes(""));
        vm.expectCall(TOKEN, issue);

        vm.prank(FACTORY);
        assertEq(classroom.claimRewards(), expectedRewards);
        assertEq(classroom.pendingRewards(), 0);
    }

    function test_ClaimRewardsRevertsWhenNoRewardsArePending() public {
        vm.expectRevert("Sem recompensas pendentes");
        vm.prank(FACTORY);
        classroom.claimRewards();
    }

    function test_ClaimRewardsRevertsWhenCallerIsNotFactory() public {
        vm.expectRevert("Apenas a Fabrica pode realizar essa operacao");
        vm.prank(PLAYER);
        classroom.claimRewards();
    }

    function _createClassroom(uint8 initialLevel, uint8 initialCount) private returns (Classroom clone) {
        clone = Classroom(Clones.clone(address(implementation)));
        vm.prank(FACTORY);
        clone.initialize(PLAYER, TOKEN, initialLevel, initialCount);
    }

    function _mockStudentPayment(bool succeeds) private returns (bytes memory transfer) {
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.balanceOf, (PLAYER)), abi.encode(ONE_RAM));
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.allowance, (PLAYER, address(classroom))), abi.encode(ONE_RAM));
        transfer = abi.encodeCall(IRAMToken.transferFrom, (PLAYER, address(classroom), ONE_RAM));
        vm.mockCall(TOKEN, transfer, abi.encode(succeeds));
    }
}
