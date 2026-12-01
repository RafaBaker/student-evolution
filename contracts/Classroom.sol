// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {IClassroomFactory} from "./IClassroomFactory.sol";
import {IRAMToken} from "./IRAMToken.sol";

contract Classroom is Initializable {
    uint256 private constant MULTIPLIER_SCALE = 100;
    uint256 private constant UPGRADED_MULTIPLIER = 150;
    uint256 public constant UPGRADE_PRICE = 10;
    uint256 public constant STUDENT_PRICE = 1;

    uint256 public id;
    address public owner;
    address public factory;

    mapping(uint8 => uint256) public studentsByLevel; // Guarda a quantidade de estudantes por nível
    mapping(uint8 => uint256) public studentsPrice;   // Preço dos estudantes por nível (em unidades mínimas de RAM)

    IRAMToken public ramToken;
    uint256 public productionRate;
    uint256 private lastAccrual;
    uint256 private accruedScaledRewards; // Unidades mínimas de RAM multiplicadas por MULTIPLIER_SCALE.
    uint256 public productionMultiplier;

    event StudentsMerged(address indexed player, uint8 oldLevel, uint8 newLevel);
    event PurchasedStudent(address indexed player, address classroom, uint level);
    event ClassroomUpgraded(address indexed player, uint256 newMultiplier);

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
        studentsPrice[1] = STUDENT_PRICE * (10 ** uint256(ramToken.decimals()));
        productionRate = uint256(IClassroomFactory(msg.sender).productionRates(_initialLevel)) * _initialCount;
        productionMultiplier = MULTIPLIER_SCALE;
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

    function effectiveProductionRate() public view returns (uint256) {
        return productionRate * productionMultiplier / MULTIPLIER_SCALE;
    }

    function pendingRewards() public view returns (uint256) {
        return _pendingScaledRewards() / MULTIPLIER_SCALE;
    }

    function claimRewards() external onlyFactory returns (uint256 amount) {
        _accrueRewards();
        amount = accruedScaledRewards / MULTIPLIER_SCALE;
        require(amount != 0, "Sem recompensas pendentes");
        accruedScaledRewards %= MULTIPLIER_SCALE;
        ramToken.issueToken(owner, amount);
    }

    // Valida nível, saldo e allowance; cobra e queima RAM; adiciona o estudante na sala
    function buyStudent(uint8 level) external onlyFactory {
        require(level == 1, "Apenas estudantes de nivel 1 podem ser comprados");
        uint256 preco = studentsPrice[level];
        require(preco > 0, "Nivel nao disponivel para compra");

        uint128 rate = IClassroomFactory(factory).productionRates(level);
        require(rate != 0, "Nivel invalido");
        require(ramToken.balanceOf(owner) >= preco, "Saldo insuficiente");
        require(
            ramToken.allowance(owner, address(this)) >= preco,
            "Allowance insuficiente: faca approve no RAMToken antes"
        );

        _accrueRewards();
        studentsByLevel[level] += 1;
        productionRate += uint256(rate);

        bool status = ramToken.transferFrom(owner, address(this), preco);
        require(status, "Nao foi possivel transferir os RAM's para a sala");
        ramToken.burn(preco);

        emit PurchasedStudent(owner, address(this), level);
    }

    function upgradeClassroom() external onlyFactory {
        require(productionMultiplier == MULTIPLIER_SCALE, "Sala ja melhorada");

        _accrueRewards();
        productionMultiplier = UPGRADED_MULTIPLIER;

        ramToken.burn(UPGRADE_PRICE* (10 ** uint256(ramToken.decimals()))); // aqui ele queima o saldo da própria sala

        emit ClassroomUpgraded(owner, productionMultiplier);
    }

    function _accrueRewards() internal {
        accruedScaledRewards = _pendingScaledRewards();
        lastAccrual = block.timestamp;
    }

    function _pendingScaledRewards() private view returns (uint256) {
        return accruedScaledRewards + productionRate * productionMultiplier * (block.timestamp - lastAccrual);
    }
}
