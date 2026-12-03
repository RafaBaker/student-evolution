// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import "@openzeppelin/contracts/proxy/Clones.sol";
import "./Classroom.sol";

contract CFactory {

    address public template;
    address public immutable ramToken;
    event ClassroomCreated(address indexed player, address indexed classroom);
    event RAMClaimed(address indexed player, address indexed classroom, uint256 amount);

    mapping (address => address[]) classroomsByPlayer;
    mapping (address => address) public classroomOwner;
    mapping (uint256 => uint128) public productionRates;

    constructor(address ramToken_, uint128[] memory rates) {
        require(ramToken_.code.length != 0, "Token RAM invalido");
        require(rates.length >= 2 && rates.length <= type(uint8).max, "Quantidade de niveis invalida");

        ramToken = ramToken_;
        for (uint256 index = 0; index < rates.length; ++index) {
            require(rates[index] != 0, "Taxa de producao invalida");
            productionRates[index + 1] = rates[index];
        }
        template = address(new Classroom());
    }

    modifier onlyClassroomOwner(address classroom) {
        address owner = classroomOwner[classroom];
        require(owner != address(0), "Sala nao registrada");
        require(owner == msg.sender, "Voce nao eh o dono da sala...");
        _;
    }

    function createClassroom() external returns (address){
        address classroom = Clones.clone(template);
        address player = msg.sender;

        Classroom(classroom).initialize(player, ramToken, 1, 2);
        classroomOwner[classroom] = player;
        classroomsByPlayer[player].push(classroom);

        emit ClassroomCreated(player, classroom);
        return classroom;
    }

    function getClassrooms(address player) external view returns (address[] memory){
        return classroomsByPlayer[player];
    }


    function mergeStudents(address classroom, uint8 level) external onlyClassroomOwner(classroom) {
        Classroom(classroom).mergeStudents(level);
    }

    function buyStudent(address classroom, uint8 level) external onlyClassroomOwner(classroom) {
        Classroom(classroom).buyStudent(level);
    }

    function upgradeClassroom(address classroom) external onlyClassroomOwner(classroom) {
        Classroom(classroom).upgradeClassroom();
    }

    function claimRewards(address classroom) external onlyClassroomOwner(classroom) returns (uint256 amount) {
        amount = Classroom(classroom).claimRewards();
        emit RAMClaimed(msg.sender, classroom, amount);
    }
}
