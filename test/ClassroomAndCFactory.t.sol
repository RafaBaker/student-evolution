// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";

contract ClassroomTest is Test {
    function test_InitializeSetsOwnerFactoryAndInitialStudents() public {}

    function test_InitializeRevertsOnImplementation() public {}

    function test_InitializeRevertsOnAlreadyInitializedClone() public {}

    function test_MergeStudentsCombinesTwoStudentsIntoOneOfNextLevel() public {}

    function test_MergeStudentsEmitsStudentsMerged() public {}

    function test_MergeStudentsRevertsWhenCallerIsNotFactory() public {}

    function test_MergeStudentsRevertsWithFewerThanTwoStudents() public {}

    function test_MergeStudentsRevertsAtMaximumLevel() public {}
}

contract CFactoryTest is Test {
    function test_CreateClassroomRegistersAndInitializesClone() public {}

    function test_CreateClassroomEmitsCloneCreated() public {}

    function test_CreateClassroomKeepsCloneStateIndependent() public {}

    function test_GetClassroomsReturnsOnlyRoomsOwnedByPlayer() public {}

    function test_GetClassroomsReturnsEmptyArrayForNewPlayer() public {}

    function test_MergeStudentsForwardsCallToRegisteredClassroom() public {}

    function test_MergeStudentsRevertsForUnregisteredClassroom() public {}

    function test_MergeStudentsRevertsWhenCallerDoesNotOwnClassroom() public {}
}
