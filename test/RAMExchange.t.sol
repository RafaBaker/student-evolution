// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {RAMExchange} from "../contracts/RAMExchange.sol";
import {RAMToken} from "../contracts/RAMToken.sol";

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
}
