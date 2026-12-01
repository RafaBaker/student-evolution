// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IRAMToken} from "../contracts/IRAMToken.sol";
import {RAMExchange} from "../contracts/RAMExchange.sol";
import {RAMToken} from "../contracts/RAMToken.sol";

contract SixDecimalRAMTokenMock is RAMToken {
    function decimals() public pure override returns (uint8) {
        return 6;
    }
}

contract FailingTransferFromToken is IRAMToken {
    uint8 private immutable _decimals;

    constructor(uint8 decimals_) {
        _decimals = decimals_;
    }

    function decimals() external view returns (uint8) {
        return _decimals;
    }

    function balanceOf(address) external pure returns (uint256) {
        return type(uint256).max;
    }

    function allowance(address, address) external pure returns (uint256) {
        return type(uint256).max;
    }

    function approve(address, uint256) external pure returns (bool) {
        return true;
    }

    function transferFrom(address, address, uint256) external pure returns (bool) {
        return false;
    }

    function burn(uint256) external {}

    function issueToken(address, uint256) external {}
}

contract RejectEthReceiver {
    function approveAndSwap(RAMToken token, RAMExchange exchange, uint256 amount) external {
        token.approve(address(exchange), amount);
        exchange.changeRamForETH(amount);
    }

    receive() external payable {
        revert("ETH rejected");
    }
}

contract RAMExchangeTest is Test {
    uint256 private constant RATE_WEI_PER_TOKEN = 1000;
    uint256 private constant INITIAL_LIQUIDITY = 0.001 ether;
    uint256 private constant ONE_RAM = 1e18;

    RAMToken private token;
    RAMExchange private exchange;
    address private player = address(0xA11CE);
    address private stranger = address(0xB0B);

    event LiquidezDepositada(address indexed remetente, uint256 valor);
    event ExchangeRealizado(address indexed usuario, uint256 quantidadeRam, uint256 valorEth);

    function setUp() public {
        token = new RAMToken();
        token.setSalasAutorizadas(address(this), true);
        exchange = new RAMExchange{value: INITIAL_LIQUIDITY}(address(token), RATE_WEI_PER_TOKEN);
        vm.deal(player, 1 ether);
    }

    // --- Constructor ---

    function test_ConstructorSetsAdminTokenRateScaleAndInitialLiquidity() public view {
        assertEq(exchange.admin(), address(this));
        assertEq(address(exchange.methods()), address(token));
        assertEq(exchange.rateWeiPerToken(), RATE_WEI_PER_TOKEN);
        assertEq(exchange.tokenScale(), ONE_RAM);
        assertEq(exchange.rateWei(), 1000);
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY);
    }

    function test_ConstructorAllowsZeroInitialLiquidity() public {
        RAMExchange emptyExchange = new RAMExchange(address(token), RATE_WEI_PER_TOKEN);
        assertEq(address(emptyExchange).balance, 0);
        assertEq(emptyExchange.admin(), address(this));
    }

    function test_ConstructorUsesCustomTokenDecimals() public {
        SixDecimalRAMTokenMock sixDecimalToken = new SixDecimalRAMTokenMock();
        sixDecimalToken.setSalasAutorizadas(address(this), true);
        RAMExchange sixDecimalExchange =
            new RAMExchange{value: INITIAL_LIQUIDITY}(address(sixDecimalToken), RATE_WEI_PER_TOKEN);

        assertEq(sixDecimalExchange.tokenScale(), 1e6);

        uint256 ramAmount = 2e6;
        sixDecimalToken.issueToken(player, ramAmount);
        uint256 playerEthBefore = player.balance;

        vm.startPrank(player);
        sixDecimalToken.approve(address(sixDecimalExchange), ramAmount);
        sixDecimalExchange.changeRamForETH(ramAmount);
        vm.stopPrank();

        assertEq(sixDecimalToken.balanceOf(player), 0);
        assertEq(sixDecimalToken.totalSupply(), 0);
        assertEq(player.balance, playerEthBefore + 2 * RATE_WEI_PER_TOKEN);
    }

    function test_ConstructorRevertsOnZeroTokenAddress() public {
        vm.expectRevert("Endereco do token invalido");
        new RAMExchange(address(0), RATE_WEI_PER_TOKEN);
    }

    function test_ConstructorRevertsOnZeroRate() public {
        vm.expectRevert("Taxa invalida");
        new RAMExchange(address(token), 0);
    }

    // --- depositarLiquidez ---

    function test_DepositarLiquidezOnlyAdminAndEmitsEvent() public {
        vm.expectEmit(true, false, false, true, address(exchange));
        emit LiquidezDepositada(address(this), 0.01 ether);
        exchange.depositarLiquidez{value: 0.01 ether}();
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY + 0.01 ether);

        vm.deal(stranger, 1 ether);
        vm.prank(stranger);
        vm.expectRevert("voce nao pode chamar esse metodo");
        exchange.depositarLiquidez{value: 0.01 ether}();
    }

    function test_DepositarLiquidezRevertsOnZeroValue() public {
        vm.expectRevert("Valor de ETH invalido");
        exchange.depositarLiquidez{value: 0}();
    }

    function test_DepositarLiquidezEnablesSwapOnInitiallyEmptyExchange() public {
        RAMExchange emptyExchange = new RAMExchange(address(token), RATE_WEI_PER_TOKEN);
        token.issueToken(player, ONE_RAM);

        vm.startPrank(player);
        token.approve(address(emptyExchange), ONE_RAM);
        vm.expectRevert("Liquidez insuficiente");
        emptyExchange.changeRamForETH(ONE_RAM);
        vm.stopPrank();

        emptyExchange.depositarLiquidez{value: RATE_WEI_PER_TOKEN}();

        uint256 playerEthBefore = player.balance;
        vm.prank(player);
        emptyExchange.changeRamForETH(ONE_RAM);

        assertEq(player.balance, playerEthBefore + RATE_WEI_PER_TOKEN);
        assertEq(address(emptyExchange).balance, 0);
        assertEq(token.balanceOf(player), 0);
    }

    // --- changeRamForETH ---

    function test_ChangeRamForETHBurnsRamTransfersEthAndEmitsEvent() public {
        uint256 ramAmount = 2 * ONE_RAM;
        uint256 expectedEth = (ramAmount * RATE_WEI_PER_TOKEN) / ONE_RAM;

        token.issueToken(player, ramAmount);
        uint256 playerEthBefore = player.balance;

        vm.startPrank(player);
        token.approve(address(exchange), ramAmount);

        vm.expectEmit(true, false, false, true, address(exchange));
        emit ExchangeRealizado(player, ramAmount, expectedEth);
        exchange.changeRamForETH(ramAmount);
        vm.stopPrank();

        assertEq(token.balanceOf(player), 0);
        assertEq(token.balanceOf(address(exchange)), 0);
        assertEq(token.totalSupply(), 0);
        assertEq(player.balance, playerEthBefore + expectedEth);
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY - expectedEth);
    }

    function test_ChangeRamForETHWithPartialBalanceAndAllowance() public {
        uint256 minted = 5 * ONE_RAM;
        uint256 approved = 3 * ONE_RAM;
        uint256 swapped = 2 * ONE_RAM;
        uint256 expectedEth = (swapped * RATE_WEI_PER_TOKEN) / ONE_RAM;

        token.issueToken(player, minted);
        uint256 playerEthBefore = player.balance;

        vm.startPrank(player);
        token.approve(address(exchange), approved);
        exchange.changeRamForETH(swapped);
        vm.stopPrank();

        assertEq(token.balanceOf(player), minted - swapped);
        assertEq(token.allowance(player, address(exchange)), approved - swapped);
        assertEq(token.totalSupply(), minted - swapped);
        assertEq(player.balance, playerEthBefore + expectedEth);
    }

    function test_ChangeRamForETHFractionalAmountRoundsDownEth() public {
        // 1.5e15 * 1000 / 1e18 = 1.5 -> floors to 1 wei
        uint256 ramAmount = 1_500_000_000_000_000;
        uint256 expectedEth = (ramAmount * RATE_WEI_PER_TOKEN) / ONE_RAM;
        assertEq(expectedEth, 1);

        token.issueToken(player, ramAmount);
        uint256 playerEthBefore = player.balance;

        vm.startPrank(player);
        token.approve(address(exchange), ramAmount);
        exchange.changeRamForETH(ramAmount);
        vm.stopPrank();

        assertEq(player.balance, playerEthBefore + 1);
        assertEq(token.balanceOf(player), 0);
        assertEq(token.totalSupply(), 0);
    }

    function test_ChangeRamForETHAtExactLiquidityBoundary() public {
        // INITIAL_LIQUIDITY = 1e15 wei; at 1000 wei/RAM, max redeemable is 1e12 RAM
        uint256 maxRam = (INITIAL_LIQUIDITY / RATE_WEI_PER_TOKEN) * ONE_RAM;
        token.issueToken(player, maxRam);
        uint256 playerEthBefore = player.balance;

        vm.startPrank(player);
        token.approve(address(exchange), maxRam);
        exchange.changeRamForETH(maxRam);
        vm.stopPrank();

        assertEq(address(exchange).balance, 0);
        assertEq(player.balance, playerEthBefore + INITIAL_LIQUIDITY);
        assertEq(token.totalSupply(), 0);
    }

    function test_ChangeRamForETHMultipleSwapsByMultipleUsers() public {
        uint256 playerRam = 3 * ONE_RAM;
        uint256 strangerRam = 5 * ONE_RAM;

        token.issueToken(player, playerRam);
        token.issueToken(stranger, strangerRam);
        vm.deal(stranger, 1 ether);

        uint256 playerEthBefore = player.balance;
        uint256 strangerEthBefore = stranger.balance;

        vm.startPrank(player);
        token.approve(address(exchange), playerRam);
        exchange.changeRamForETH(playerRam);
        vm.stopPrank();

        vm.startPrank(stranger);
        token.approve(address(exchange), strangerRam);
        exchange.changeRamForETH(strangerRam);
        vm.stopPrank();

        uint256 expectedPlayerEth = 3 * RATE_WEI_PER_TOKEN;
        uint256 expectedStrangerEth = 5 * RATE_WEI_PER_TOKEN;

        assertEq(player.balance, playerEthBefore + expectedPlayerEth);
        assertEq(stranger.balance, strangerEthBefore + expectedStrangerEth);
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY - expectedPlayerEth - expectedStrangerEth);
        assertEq(token.totalSupply(), 0);
    }

    function test_ChangeRamForETHRevertsOnZeroAmount() public {
        vm.prank(player);
        vm.expectRevert("Quantia invalida");
        exchange.changeRamForETH(0);
    }

    function test_ChangeRamForETHRevertsWhenEthAmountRoundsToZero() public {
        token.issueToken(player, ONE_RAM);
        vm.startPrank(player);
        token.approve(address(exchange), ONE_RAM);
        vm.expectRevert("Valor em ETH invalido");
        exchange.changeRamForETH(1); // 1 * 1000 / 1e18 == 0
        vm.stopPrank();
    }

    function test_ChangeRamForETHRevertsWithoutAllowance() public {
        token.issueToken(player, ONE_RAM);
        vm.prank(player);
        vm.expectRevert("Allowance insuficiente: faca approve no RAMToken antes");
        exchange.changeRamForETH(ONE_RAM);
    }

    function test_ChangeRamForETHRevertsWhenAllowanceIsLessThanAmount() public {
        token.issueToken(player, ONE_RAM);
        vm.startPrank(player);
        token.approve(address(exchange), ONE_RAM - 1);
        vm.expectRevert("Allowance insuficiente: faca approve no RAMToken antes");
        exchange.changeRamForETH(ONE_RAM);
        vm.stopPrank();
    }

    function test_ChangeRamForETHRevertsWhenUserBalanceIsInsufficient() public {
        uint256 playerBalance = ONE_RAM - 1;
        token.issueToken(player, playerBalance);

        vm.startPrank(player);
        token.approve(address(exchange), ONE_RAM);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientBalance.selector, player, playerBalance, ONE_RAM
            )
        );
        exchange.changeRamForETH(ONE_RAM);
        vm.stopPrank();

        assertEq(token.balanceOf(player), playerBalance);
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY);
    }

    function test_ChangeRamForETHRevertsWhenLiquidityIsInsufficient() public {
        // INITIAL_LIQUIDITY = 1e15 wei; at 1000 wei/RAM, max redeemable is 1e12 RAM
        uint256 hugeRam = (INITIAL_LIQUIDITY / RATE_WEI_PER_TOKEN + 1) * ONE_RAM;
        token.issueToken(player, hugeRam);
        vm.startPrank(player);
        token.approve(address(exchange), hugeRam);
        vm.expectRevert("Liquidez insuficiente");
        exchange.changeRamForETH(hugeRam);
        vm.stopPrank();
    }

    function test_ChangeRamForETHRevertsWhenTransferFromReturnsFalse() public {
        FailingTransferFromToken failingToken = new FailingTransferFromToken(18);
        RAMExchange failingExchange =
            new RAMExchange{value: INITIAL_LIQUIDITY}(address(failingToken), RATE_WEI_PER_TOKEN);

        vm.prank(player);
        vm.expectRevert("Nao foi possivel transferir os RAM's para o market");
        failingExchange.changeRamForETH(ONE_RAM);
    }

    function test_ChangeRamForETHRevertsWhenEthTransferFails() public {
        RejectEthReceiver receiver = new RejectEthReceiver();
        token.issueToken(address(receiver), ONE_RAM);

        vm.expectRevert("Falha ao enviar ETH para o usuario");
        receiver.approveAndSwap(token, exchange, ONE_RAM);

        // State must remain unchanged on revert
        assertEq(token.balanceOf(address(receiver)), ONE_RAM);
        assertEq(token.totalSupply(), ONE_RAM);
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY);
    }

    function testFuzz_ChangeRamForETH(uint256 ramAmount) public {
        uint256 minRam = ONE_RAM / RATE_WEI_PER_TOKEN; // produces 1 wei
        uint256 maxRam = (INITIAL_LIQUIDITY / RATE_WEI_PER_TOKEN) * ONE_RAM;
        ramAmount = bound(ramAmount, minRam, maxRam);

        uint256 expectedEth = (ramAmount * RATE_WEI_PER_TOKEN) / ONE_RAM;
        token.issueToken(player, ramAmount);
        uint256 playerEthBefore = player.balance;

        vm.startPrank(player);
        token.approve(address(exchange), ramAmount);
        exchange.changeRamForETH(ramAmount);
        vm.stopPrank();

        assertEq(token.balanceOf(player), 0);
        assertEq(token.totalSupply(), 0);
        assertEq(player.balance, playerEthBefore + expectedEth);
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY - expectedEth);
    }
}
