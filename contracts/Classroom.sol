// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";

contract Classroom is Initializable {
    uint256 public id;
    address public owner;
    address public factory;

    mapping(uint8 => uint256) public studentsByLevel; // Guarda a quantidade de estudantes por nível

    event StudentsMerged(address indexed player, uint8 oldLevel, uint8 newLevel);

    modifier onlyFactory {
        require(
            msg.sender == factory, "Apenas a Fabrica pode realizar essa operacao"
        );
        _;
    }

    constructor() {
        _disableInitializers();
    }

    function initialize(address _owner, uint8 _initialLevel, uint8 _initialCount) external initializer {
        owner = _owner;
        factory = msg.sender;
        studentsByLevel[_initialLevel] = _initialCount;
    }

    function mergeStudents(uint8 level) external onlyFactory{
        require(studentsByLevel[level] >= 2, "Precisa de mais de dois alunos de mesmo nivel");
        // TODO validar se não chegou no nível máximo

        studentsByLevel[level] -= 2;
        studentsByLevel[level+1] += 1;
        emit StudentsMerged(owner, level, level+1);
    }

    // Quanto de RAM pode ser resgatado nessa Classroom
    function pendingRewards() public{

    }

    // Valida niveis, capacidade; calcula o preço; adiciona o estudante na sala
    function buyStudent() external onlyFactory {

    }

    function updagradeClassroom() external onlyFactory {

    }

    // Função interna que registra productionRate × tempo decorrido antes de uma fusão, compra ou melhoria alterar a taxa.
    function _accrueRewards() internal {

    }
}
