// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import "@openzeppelin/contracts/proxy/Clones.sol";
import "./Classroom.sol";

contract CFactory {

    address public template;
    event ClassroomCreated(address indexed player, address indexed classroom);

    mapping (address => address[]) classroomsByPlayer;
    mapping (address => address) public classroomOwner;

    constructor() {
        template = address(new Classroom());
    }

    function createClassroom() external returns (address){
        address classroom = Clones.clone(template);
        address player = msg.sender;

        Classroom(classroom).initialize(player, 1, 1); // level inicial = 1; quantidade inicial = 1
        classroomOwner[classroom] = player;
        classroomsByPlayer[player].push(classroom);

        emit ClassroomCreated(player, classroom);
        return classroom;
    }

    function getClassrooms(address player) external view returns (address[] memory){
        return classroomsByPlayer[player];
    }


    function mergeStudents(address classroom, uint8 level) external {
        address owner = classroomOwner[classroom];

        // Verifica se a sala está registrada
        require(owner != address(0), "Sala nao registrada");
        require(owner == msg.sender, "Voce nao eh o dono da sala...");

        Classroom(classroom).mergeStudents(level);
    }
}
