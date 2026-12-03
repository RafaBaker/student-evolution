// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {CFactory} from "../contracts/CFactory.sol";
import {Classroom} from "../contracts/Classroom.sol";
import {IRAMToken} from "../contracts/IRAMToken.sol";

contract CFactoryTest is Test {
    address private constant PLAYER = address(0xA11CE);
    address private constant OTHER_PLAYER = address(0xB0B);
    address private constant TOKEN = address(0xBEEF);
    uint128 private constant LEVEL_1_RATE = 1 ether;
    uint128 private constant LEVEL_2_RATE = 3 ether;

    CFactory private factory;
    uint128[] private rates;

    function setUp() public {
        // CFactory requires the token address to contain code.
        vm.etch(TOKEN, hex"00");
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.decimals, ()), abi.encode(uint8(18)));
        rates.push(LEVEL_1_RATE);
        rates.push(LEVEL_2_RATE);
        factory = new CFactory(TOKEN, rates);
    }

    function test_ConstructorStoresTokenAndRatesByLevel() public view {
        assertEq(factory.ramToken(), TOKEN);
        assertGt(factory.template().code.length, 0);
        assertEq(factory.productionRates(1), LEVEL_1_RATE);
        assertEq(factory.productionRates(2), LEVEL_2_RATE);
        assertEq(factory.productionRates(3), 0);
    }

    function test_ConstructorRevertsWhenTokenHasNoCode() public {
        vm.expectRevert("Token RAM invalido");
        new CFactory(OTHER_PLAYER, rates);
    }

    function test_ConstructorRevertsWithInvalidLevelCount() public {
        uint128[] memory tooFewRates = new uint128[](1);
        uint128[] memory tooManyRates = new uint128[](uint256(type(uint8).max) + 1);

        vm.expectRevert("Quantidade de niveis invalida");
        new CFactory(TOKEN, tooFewRates);

        vm.expectRevert("Quantidade de niveis invalida");
        new CFactory(TOKEN, tooManyRates);
    }

    function test_ConstructorRevertsWithZeroProductionRate() public {
        rates[1] = 0;
        vm.expectRevert("Taxa de producao invalida");
        new CFactory(TOKEN, rates);
    }

    function test_CreateClassroomRegistersAndInitializesCloneAndEmitsEvent() public {
        address expectedClassroom = vm.computeCreateAddress(address(factory), vm.getNonce(address(factory)));
        vm.expectEmit(true, true, false, false, address(factory));
        emit CFactory.ClassroomCreated(PLAYER, expectedClassroom);

        address classroom = _createClassroom(PLAYER);
        assertEq(classroom, expectedClassroom);
        assertEq(factory.classroomOwner(classroom), PLAYER);
        assertEq(Classroom(classroom).owner(), PLAYER);
        assertEq(Classroom(classroom).factory(), address(factory));
        assertEq(Classroom(classroom).studentsByLevel(1), 2);
    }

    function test_GetClassroomsListsOnlyThePlayersClones() public {
        address first = _createClassroom(PLAYER);
        address other = _createClassroom(OTHER_PLAYER);
        address second = _createClassroom(PLAYER);

        address[] memory playerClassrooms = factory.getClassrooms(PLAYER);
        assertEq(playerClassrooms.length, 2);
        assertEq(playerClassrooms[0], first);
        assertEq(playerClassrooms[1], second);
        assertNotEq(first, second);

        address[] memory otherClassrooms = factory.getClassrooms(OTHER_PLAYER);
        assertEq(otherClassrooms.length, 1);
        assertEq(otherClassrooms[0], other);
        assertEq(factory.getClassrooms(address(0xCAFE)).length, 0);
    }

    function test_MergeStudentsForwardsLevelToRegisteredClassroom() public {
        address classroom = _createClassroom(PLAYER);
        bytes memory merge = abi.encodeCall(Classroom.mergeStudents, (1));
        vm.mockCall(classroom, merge, bytes(""));
        vm.expectCall(classroom, merge);

        vm.prank(PLAYER);
        factory.mergeStudents(classroom, 1);
    }

    function test_MergeStudentsRevertsForUnregisteredClassroom() public {
        address unregisteredClassroom = factory.template();

        vm.expectRevert("Sala nao registrada");
        vm.prank(PLAYER);
        factory.mergeStudents(unregisteredClassroom, 1);
    }

    function test_MergeStudentsRevertsWhenCallerDoesNotOwnClassroom() public {
        address classroom = _createClassroom(PLAYER);

        vm.expectRevert("Voce nao eh o dono da sala...");
        vm.prank(OTHER_PLAYER);
        factory.mergeStudents(classroom, 1);
    }

    function test_BuyStudentForwardsLevelToRegisteredClassroom() public {
        address classroom = _createClassroom(PLAYER);
        bytes memory buy = abi.encodeCall(Classroom.buyStudent, (1));
        vm.mockCall(classroom, buy, bytes(""));
        vm.expectCall(classroom, buy);

        vm.prank(PLAYER);
        factory.buyStudent(classroom, 1);
    }

    function test_BuyStudentRevertsForUnregisteredClassroom() public {
        address unregisteredClassroom = factory.template();

        vm.expectRevert("Sala nao registrada");
        vm.prank(PLAYER);
        factory.buyStudent(unregisteredClassroom, 1);
    }

    function test_BuyStudentRevertsWhenCallerDoesNotOwnClassroom() public {
        address classroom = _createClassroom(PLAYER);

        vm.expectRevert("Voce nao eh o dono da sala...");
        vm.prank(OTHER_PLAYER);
        factory.buyStudent(classroom, 1);
    }

    function test_UpgradeClassroomForwardsCallToRegisteredClassroom() public {
        address classroom = _createClassroom(PLAYER);
        bytes memory upgrade = abi.encodeCall(Classroom.upgradeClassroom, ());
        vm.mockCall(classroom, upgrade, bytes(""));
        vm.expectCall(classroom, upgrade);

        vm.prank(PLAYER);
        factory.upgradeClassroom(classroom);
    }

    function test_UpgradeClassroomRevertsWhenCallerDoesNotOwnClassroom() public {
        address classroom = _createClassroom(PLAYER);

        vm.expectRevert("Voce nao eh o dono da sala...");
        vm.prank(OTHER_PLAYER);
        factory.upgradeClassroom(classroom);
    }

    function test_ClaimRewardsReturnsClassroomAmountAndEmitsEvent() public {
        address classroom = _createClassroom(PLAYER);
        uint256 expectedRewards = 35 ether;
        bytes memory claim = abi.encodeCall(Classroom.claimRewards, ());
        vm.mockCall(classroom, claim, abi.encode(expectedRewards));
        vm.expectCall(classroom, claim);

        vm.expectEmit(true, true, false, true, address(factory));
        emit CFactory.RAMClaimed(PLAYER, classroom, expectedRewards);
        vm.prank(PLAYER);
        assertEq(factory.claimRewards(classroom), expectedRewards);
    }

    function test_ClaimRewardsRevertsWhenCallerDoesNotOwnClassroom() public {
        address classroom = _createClassroom(PLAYER);

        vm.expectRevert("Voce nao eh o dono da sala...");
        vm.prank(OTHER_PLAYER);
        factory.claimRewards(classroom);
    }

    function _createClassroom(address owner) private returns (address) {
        vm.prank(owner);
        return factory.createClassroom();
    }
}
