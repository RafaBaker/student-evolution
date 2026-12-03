// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IClassroomFactory} from "../contracts/IClassroomFactory.sol";
import {RAMToken} from "../contracts/RAMToken.sol";

contract MockClassroomFactory is IClassroomFactory {
    address private immutable _ramToken;
    mapping(address => address) private _owners;

    constructor(address ramToken_) {
        _ramToken = ramToken_;
    }

    function setClassroomOwner(address classroom, address owner) external {
        _owners[classroom] = owner;
    }

    function classroomOwner(address classroom) external view returns (address) {
        return _owners[classroom];
    }

    function productionRates(uint256) external pure returns (uint128) {
        return 1 ether;
    }

    function ramToken() external view returns (address) {
        return _ramToken;
    }
}

contract RAMTokenTest is Test {
    uint256 private constant ONE_RAM = 1e18;

    RAMToken private token;
    address private player = address(0xA11CE);
    address private otherPlayer = address(0xB0B);
    address private classroom = address(0xC1A55);
    address private authorizedIssuer = address(0x1550E);


    function setUp() public {
        token = new RAMToken();
    }

    // --- Constructor & Metadata ---

    function test_ConstructorSetsMetadataAdminAndInitialState() public view {
        assertEq(token.name(), "RAMToken");
        assertEq(token.symbol(), "RAM");
        assertEq(token.decimals(), 18);
        assertEq(token.totalSupply(), 0);
        assertEq(token.admin(), address(this));
        assertEq(address(token.trustedFactory()), address(0));
    }

    // --- setTrustedFactory ---

    function test_SetTrustedFactorySetsFactoryAndEmitsEvent() public {
        MockClassroomFactory factory = new MockClassroomFactory(address(token));

        vm.expectEmit(true, false, false, false, address(token));
        emit RAMToken.TrustedFactorySet(address(factory));
        token.setTrustedFactory(address(factory));

        assertEq(address(token.trustedFactory()), address(factory));
    }

    function test_SetTrustedFactoryRevertsWhenCallerIsNotAdmin() public {
        MockClassroomFactory factory = new MockClassroomFactory(address(token));

        vm.prank(otherPlayer);
        vm.expectRevert("voce nao pode chamar esse metodo");
        token.setTrustedFactory(address(factory));
    }

    function test_SetTrustedFactoryRevertsWhenAlreadyConfigured() public {
        MockClassroomFactory factory1 = new MockClassroomFactory(address(token));
        MockClassroomFactory factory2 = new MockClassroomFactory(address(token));

        token.setTrustedFactory(address(factory1));

        vm.expectRevert("Fabrica ja configurada");
        token.setTrustedFactory(address(factory2));
    }

    function test_SetTrustedFactoryRevertsWhenFactoryIsNotAContract() public {
        vm.expectRevert("Fabrica invalida");
        token.setTrustedFactory(address(0));

        vm.expectRevert("Fabrica invalida");
        token.setTrustedFactory(otherPlayer);
    }

    function test_SetTrustedFactoryRevertsWhenFactoryUsesAnotherToken() public {
        RAMToken otherToken = new RAMToken();
        MockClassroomFactory wrongFactory = new MockClassroomFactory(address(otherToken));

        vm.expectRevert("Fabrica usa outro token");
        token.setTrustedFactory(address(wrongFactory));
    }

    // --- setSalasAutorizadas ---

    function test_SetSalasAutorizadasAuthorizesAndRevokesSala() public {
        assertFalse(token.salasAutorizadas(authorizedIssuer));

        token.setSalasAutorizadas(authorizedIssuer, true);
        assertTrue(token.salasAutorizadas(authorizedIssuer));

        token.setSalasAutorizadas(authorizedIssuer, false);
        assertFalse(token.salasAutorizadas(authorizedIssuer));
    }

    function test_SetSalasAutorizadasRevertsWhenCallerIsNotAdmin() public {
        vm.prank(otherPlayer);
        vm.expectRevert("voce nao pode chamar esse metodo");
        token.setSalasAutorizadas(authorizedIssuer, true);
    }

    function test_SetSalasAutorizadasRevertsOnZeroAddress() public {
        vm.expectRevert("Sala invalida");
        token.setSalasAutorizadas(address(0), true);
    }

    // --- issueToken: manual authorization path ---

    function test_ManuallyAuthorizedIssuerCanStillEmit() public {
        token.setSalasAutorizadas(address(this), true);

        vm.expectEmit(true, true, false, true, address(token));
        emit IERC20.Transfer(address(0), player, ONE_RAM);
        token.issueToken(player, ONE_RAM);

        assertEq(token.balanceOf(player), ONE_RAM);
        assertEq(token.totalSupply(), ONE_RAM);
    }

    function test_ManuallyAuthorizedIssuerCanEmitToMultipleRecipientsWithoutFactory() public {
        token.setSalasAutorizadas(authorizedIssuer, true);

        vm.startPrank(authorizedIssuer);
        token.issueToken(player, ONE_RAM);
        token.issueToken(otherPlayer, 2 * ONE_RAM);
        vm.stopPrank();

        assertEq(token.balanceOf(player), ONE_RAM);
        assertEq(token.balanceOf(otherPlayer), 2 * ONE_RAM);
        assertEq(token.totalSupply(), 3 * ONE_RAM);
    }

    function test_RevokedIssuerCannotEmit() public {
        token.setSalasAutorizadas(authorizedIssuer, true);
        vm.prank(authorizedIssuer);
        token.issueToken(player, ONE_RAM);

        token.setSalasAutorizadas(authorizedIssuer, false);
        vm.prank(authorizedIssuer);
        vm.expectRevert("Fabrica nao configurada");
        token.issueToken(player, ONE_RAM);
    }

    // --- issueToken: trustedFactory path ---

    function test_RegisteredClassroomCanEmitToItsOwner() public {
        MockClassroomFactory factory = new MockClassroomFactory(address(token));
        factory.setClassroomOwner(classroom, player);
        token.setTrustedFactory(address(factory));

        vm.expectEmit(true, true, false, true, address(token));
        emit IERC20.Transfer(address(0), player, 5 * ONE_RAM);
        vm.prank(classroom);
        token.issueToken(player, 5 * ONE_RAM);

        assertEq(token.balanceOf(player), 5 * ONE_RAM);
        assertEq(token.totalSupply(), 5 * ONE_RAM);
    }

    function test_IssueTokenRevertsWhenFactoryIsNotConfigured() public {
        vm.prank(classroom);
        vm.expectRevert("Fabrica nao configurada");
        token.issueToken(player, ONE_RAM);
    }

    function test_IssueTokenRevertsWhenClassroomIsNotRegistered() public {
        MockClassroomFactory factory = new MockClassroomFactory(address(token));
        token.setTrustedFactory(address(factory));

        vm.prank(otherPlayer);
        vm.expectRevert("Sala nao registrada");
        token.issueToken(otherPlayer, ONE_RAM);
    }

    function test_IssueTokenRevertsWhenRecipientIsNotClassroomOwner() public {
        MockClassroomFactory factory = new MockClassroomFactory(address(token));
        factory.setClassroomOwner(classroom, player);
        token.setTrustedFactory(address(factory));

        vm.prank(classroom);
        vm.expectRevert("Destinatario deve ser o dono da sala");
        token.issueToken(otherPlayer, ONE_RAM);
    }

    // --- issueToken: argument validations ---

    function test_IssueTokenRevertsOnZeroRecipient() public {
        token.setSalasAutorizadas(address(this), true);

        vm.expectRevert("Destinatario invalido");
        token.issueToken(address(0), ONE_RAM);
    }

    function test_IssueTokenRevertsOnZeroAmount() public {
        token.setSalasAutorizadas(address(this), true);
        vm.expectRevert("Quantia invalida");
        token.issueToken(player, 0);

        MockClassroomFactory factory = new MockClassroomFactory(address(token));
        factory.setClassroomOwner(classroom, player);
        token.setTrustedFactory(address(factory));

        vm.prank(classroom);
        vm.expectRevert("Quantia invalida");
        token.issueToken(player, 0);
    }

    // --- ERC20 & ERC20Burnable ---

    function test_TransferAndTransferFrom() public {
        token.setSalasAutorizadas(address(this), true);
        token.issueToken(player, 10 * ONE_RAM);

        vm.expectEmit(true, true, false, true, address(token));
        emit IERC20.Transfer(player, otherPlayer, 3 * ONE_RAM);
        vm.prank(player);
        assertTrue(token.transfer(otherPlayer, 3 * ONE_RAM));
        assertEq(token.balanceOf(player), 7 * ONE_RAM);
        assertEq(token.balanceOf(otherPlayer), 3 * ONE_RAM);

        vm.expectEmit(true, true, false, true, address(token));
        emit IERC20.Approval(player, otherPlayer, 4 * ONE_RAM);
        vm.prank(player);
        assertTrue(token.approve(otherPlayer, 4 * ONE_RAM));
        assertEq(token.allowance(player, otherPlayer), 4 * ONE_RAM);

        vm.expectEmit(true, true, false, true, address(token));
        emit IERC20.Transfer(player, otherPlayer, 4 * ONE_RAM);
        vm.prank(otherPlayer);
        assertTrue(token.transferFrom(player, otherPlayer, 4 * ONE_RAM));
        assertEq(token.balanceOf(player), 3 * ONE_RAM);
        assertEq(token.balanceOf(otherPlayer), 7 * ONE_RAM);
        assertEq(token.allowance(player, otherPlayer), 0);
    }

    function test_BurnReducesBalanceAndTotalSupply() public {
        token.setSalasAutorizadas(address(this), true);
        token.issueToken(player, 5 * ONE_RAM);

        vm.expectEmit(true, true, false, true, address(token));
        emit IERC20.Transfer(player, address(0), 2 * ONE_RAM);
        vm.prank(player);
        token.burn(2 * ONE_RAM);

        assertEq(token.balanceOf(player), 3 * ONE_RAM);
        assertEq(token.totalSupply(), 3 * ONE_RAM);

        vm.prank(player);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientBalance.selector, player, 3 * ONE_RAM, 4 * ONE_RAM
            )
        );
        token.burn(4 * ONE_RAM);
    }

    function test_BurnFromConsumesAllowanceAndBurnsTokens() public {
        token.setSalasAutorizadas(address(this), true);
        token.issueToken(player, 5 * ONE_RAM);

        vm.prank(player);
        token.approve(otherPlayer, 3 * ONE_RAM);

        vm.expectEmit(true, true, false, true, address(token));
        emit IERC20.Transfer(player, address(0), 2 * ONE_RAM);
        vm.prank(otherPlayer);
        token.burnFrom(player, 2 * ONE_RAM);

        assertEq(token.balanceOf(player), 3 * ONE_RAM);
        assertEq(token.allowance(player, otherPlayer), ONE_RAM);
        assertEq(token.totalSupply(), 3 * ONE_RAM);

        vm.prank(otherPlayer);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientAllowance.selector, otherPlayer, ONE_RAM, 2 * ONE_RAM
            )
        );
        token.burnFrom(player, 2 * ONE_RAM);
    }

    // --- Fuzz ---

    function testFuzz_IssueAndBurn(address recipient, uint256 mintAmount, uint256 burnAmount) public {
        vm.assume(recipient != address(0));
        mintAmount = bound(mintAmount, 1, type(uint128).max);
        burnAmount = bound(burnAmount, 0, mintAmount);

        token.setSalasAutorizadas(address(this), true);
        token.issueToken(recipient, mintAmount);

        assertEq(token.balanceOf(recipient), mintAmount);
        assertEq(token.totalSupply(), mintAmount);

        vm.prank(recipient);
        token.burn(burnAmount);

        assertEq(token.balanceOf(recipient), mintAmount - burnAmount);
        assertEq(token.totalSupply(), mintAmount - burnAmount);
    }
}
