// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";

contract Classroom is Initializable {
    uint256 public id;
    address public owner;
    address public factory;

    mapping(uint8 => uint256) public studentsByLevel;

    constructor() {
        _disableInitializers();
    }
 
    function initialize(address _owner, address _factory, uint8 _initialLevel, uint8 _initialCount) external initializer {
        // TODO 
        id = _initialLevel;
    }

    function mergeStudents(uint8 level) public {
        // TODO
    }

    // Quanto de RAM pode ser resgatado nessa Classroom
    function pendingRewards() public{

    }

    // Valida niveis, capacidade; calcula o preço; adiciona o estudante na sala
    function buyStudent() public {

    }

    function updagradeClassroom() public {

    }

    // Função interna que registra productionRate × tempo decorrido antes de uma fusão, compra ou melhoria alterar a taxa.
    function _accrueRewards() public {

    }
}
