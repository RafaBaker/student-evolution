// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

interface IClassroomFactory {
    function classroomOwner(address classroom) external view returns (address);
    function productionRates(uint256 level) external view returns (uint128);
    function ramToken() external view returns (address);
}
