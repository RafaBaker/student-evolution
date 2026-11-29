// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {IClassroomFactory} from "./IClassroomFactory.sol";
import {IRAMToken} from "./IRAMToken.sol";

contract Classroom is Initializable {
    uint256 public id;
    address public owner;
    address public factory;

    mapping(uint8 => uint256) public studentsByLevel; // Guarda a quantidade de estudantes por nível
    mapping (uint8 => uint8) public studentsPrice;    // Preço dos estudantes por nivel

    IRAMToken public ramToken;
    uint256 public productionRate;
    uint256 private lastAccrual;
    uint256 private accruedRewards;

    event StudentsMerged(address indexed player, uint8 oldLevel, uint8 newLevel);
    event PurchasedStudent(address indexed player, address classroom, uint level);

    modifier onlyFactory {
        require(
            msg.sender == factory, "Apenas a Fabrica pode realizar essa operacao"
        );
        _;
    }

    constructor() {
        _disableInitializers();
    }

    function initialize(address _owner, address _ramToken, uint8 _initialLevel, uint8 _initialCount) external initializer {
        owner = _owner;
        factory = msg.sender;
        ramToken = IRAMToken(_ramToken);
        studentsByLevel[_initialLevel] = _initialCount;
        // TODO modificar a lógica dos preços
        studentsPrice[0] = 1;
        studentsPrice[1] = 10;
        studentsPrice[2] = 100;
        productionRate = uint256(IClassroomFactory(msg.sender).productionRates(_initialLevel)) * _initialCount;
        lastAccrual = block.timestamp;
    }

    function mergeStudents(uint8 level) external onlyFactory {
        require(studentsByLevel[level] >= 2, "Precisa de mais de dois alunos de mesmo nivel");
        IClassroomFactory registry = IClassroomFactory(factory);
        uint256 nextLevel = uint256(level) + 1;
        uint128 nextRate = registry.productionRates(nextLevel);
        require(nextRate != 0, "Nivel maximo atingido");

        _accrueRewards();
        studentsByLevel[level] -= 2;
        studentsByLevel[uint8(nextLevel)] += 1;
        productionRate = productionRate - uint256(registry.productionRates(level)) * 2 + nextRate;
        emit StudentsMerged(owner, level, uint8(nextLevel));
    }

    function pendingRewards() public view returns (uint256) {
        return accruedRewards + productionRate * (block.timestamp - lastAccrual);
    }

    function claimRewards() external onlyFactory returns (uint256 amount) {
        _accrueRewards();
        amount = accruedRewards;
        require(amount != 0, "Sem recompensas pendentes");
        accruedRewards = 0;
        ramToken.issueToken(owner, amount);
    }

    // Valida niveis, capacidade; calcula o preço; adiciona o estudante na sala
    function buyStudent(uint8 level) external onlyFactory {
        uint256 saldo = ramToken.balanceOf(address(this));
        uint256 preco = studentsPrice[level];

        require(saldo >= preco, "Saldo insuficiente");

        ramToken.burn(preco);
        studentsByLevel[level] += 1;
        emit PurchasedStudent(owner, address(this), level);

    }

    function updagradeClassroom() external onlyFactory {
        
    }

    function _accrueRewards() internal {
        accruedRewards = pendingRewards();
        lastAccrual = block.timestamp;
    }
}
