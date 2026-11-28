// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import "@openzeppelin/contracts/proxy/Clones.sol";
import "./Classroom.sol";

contract CFactory {

    address public template;
    event CloneCreated(address indexed clone);

    constructor() {
        template = address(new Classroom());
    }

    function createClone(uint256 initialData_) external {
        address clone = Clones.clone(template);
        // Classroom(clone).initialize(initialData_, initialData_, initialData_, initialData_);
        emit CloneCreated(clone);
    }

}
