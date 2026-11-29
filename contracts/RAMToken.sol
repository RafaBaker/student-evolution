//SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {IClassroomFactory} from "./IClassroomFactory.sol";

// This is the main building block for smart contracts.
contract RAMToken is ERC20, ERC20Burnable {

    address public admin;
    IClassroomFactory public trustedFactory;

    mapping(address => bool) public salasAutorizadas;

    event TrustedFactorySet(address indexed factory);

    modifier verificaAcessoAdmin(){
        require(msg.sender == admin, "voce nao pode chamar esse metodo");
        _;
    }

    modifier verificaAcessoSala(address destinatario) {
        if (!salasAutorizadas[msg.sender]) {
            IClassroomFactory factory = trustedFactory;
            require(address(factory) != address(0), "Fabrica nao configurada");
            address dono = factory.classroomOwner(msg.sender);
            require(dono != address(0), "Sala nao registrada");
            require(destinatario == dono, "Destinatario deve ser o dono da sala");
        }
        _;
    }

    constructor() ERC20("RAMToken", "RAM"){
        admin = msg.sender;
    }

    function setTrustedFactory(address factory) external verificaAcessoAdmin {
        require(address(trustedFactory) == address(0), "Fabrica ja configurada");
        require(factory.code.length != 0, "Fabrica invalida");
        IClassroomFactory registry = IClassroomFactory(factory);
        require(registry.ramToken() == address(this), "Fabrica usa outro token");
        trustedFactory = registry;
        emit TrustedFactorySet(factory);
    }

    function setSalasAutorizadas(address sala, bool status) public verificaAcessoAdmin(){
        require(sala != address(0), "Sala invalida");
        salasAutorizadas[sala] = status;
    }

    function decimals() public view virtual override returns (uint8) {
        return 18;
    }

    function issueToken(address destinatario, uint256 qtd) public verificaAcessoSala(destinatario) {
        require(destinatario != address(0), "Destinatario invalido");
        require(qtd > 0, "Quantia invalida");
        _mint(destinatario, qtd);
    }

}
