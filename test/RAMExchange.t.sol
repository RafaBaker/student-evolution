// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {IRAMToken} from "../contracts/IRAMToken.sol";
import {RAMExchange} from "../contracts/RAMExchange.sol";

contract RAMExchangeTest is Test {
    uint256 private constant RATE_WEI_PER_TOKEN = 1000;
    uint256 private constant INITIAL_LIQUIDITY = 0.001 ether;
    uint256 private constant ONE_RAM = 1e18;
    address private constant TOKEN = address(0xBEEF);
    address private constant PLAYER = address(0xA11CE);

    RAMExchange private exchange;

    function setUp() public {
        // The mock token needs code for calls without a return value.
        vm.etch(TOKEN, hex"00");
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.decimals, ()), abi.encode(uint8(18)));
        exchange = new RAMExchange{value: INITIAL_LIQUIDITY}(TOKEN, RATE_WEI_PER_TOKEN);
    }

    function test_ConstructorSetsAdminTokenRateScaleAndInitialLiquidity() public view {
        assertEq(exchange.admin(), address(this));
        assertEq(address(exchange.methods()), TOKEN);
        assertEq(exchange.rateWeiPerToken(), RATE_WEI_PER_TOKEN);
        assertEq(exchange.tokenScale(), ONE_RAM);
        assertEq(exchange.rateWei(), 1000);
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY);
    }

    function test_ConstructorRevertsOnZeroTokenAddress() public {
        vm.expectRevert("Endereco do token invalido");
        new RAMExchange(address(0), RATE_WEI_PER_TOKEN);
    }

    function test_ConstructorRevertsOnZeroRate() public {
        vm.expectRevert("Taxa invalida");
        new RAMExchange(TOKEN, 0);
    }

    function test_DepositarLiquidezOnlyAdminAndEmitsEvent() public {
        vm.expectEmit(true, false, false, true, address(exchange));
        emit RAMExchange.LiquidezDepositada(address(this), 0.01 ether);
        exchange.depositarLiquidez{value: 0.01 ether}();
        assertEq(address(exchange).balance, INITIAL_LIQUIDITY + 0.01 ether);

        vm.deal(PLAYER, 1 ether);
        vm.expectRevert("voce nao pode chamar esse metodo");
        vm.prank(PLAYER);
        exchange.depositarLiquidez{value: 0.01 ether}();
    }

    function test_DepositarLiquidezRevertsOnZeroValue() public {
        vm.expectRevert("Valor de ETH invalido");
        exchange.depositarLiquidez();
    }

    function test_ChangeRamForETHEmitsEventWithAmountAndPayout() public {
        uint256 ramAmount = 2 * ONE_RAM;
        uint256 expectedEth = 2 * RATE_WEI_PER_TOKEN;
        bytes memory transfer = _mockTokenTransfer(ramAmount, true);
        bytes memory burn = abi.encodeCall(IRAMToken.burn, (ramAmount));
        vm.mockCall(TOKEN, burn, bytes(""));
        vm.expectCall(TOKEN, transfer);
        vm.expectCall(TOKEN, burn);

        vm.expectEmit(true, false, false, true, address(exchange));
        emit RAMExchange.ExchangeRealizado(PLAYER, ramAmount, expectedEth);
        vm.prank(PLAYER);
        exchange.changeRamForETH(ramAmount);
    }

    function test_ChangeRamForETHRevertsOnZeroAmount() public {
        vm.expectRevert("Quantia invalida");
        vm.prank(PLAYER);
        exchange.changeRamForETH(0);
    }

    function test_ChangeRamForETHRevertsWhenEthAmountRoundsToZero() public {
        vm.expectRevert("Valor em ETH invalido");
        vm.prank(PLAYER);
        exchange.changeRamForETH(1);
    }

    function test_ChangeRamForETHRevertsWhenAllowanceIsLessThanAmount() public {
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.allowance, (PLAYER, address(exchange))), abi.encode(ONE_RAM - 1));

        vm.expectRevert("Allowance insuficiente: faca approve no RAMToken antes");
        vm.prank(PLAYER);
        exchange.changeRamForETH(ONE_RAM);
    }

    function test_ChangeRamForETHRevertsWhenLiquidityIsInsufficient() public {
        uint256 aboveLiquidity = (INITIAL_LIQUIDITY / RATE_WEI_PER_TOKEN + 1) * ONE_RAM;

        vm.expectRevert("Liquidez insuficiente");
        vm.prank(PLAYER);
        exchange.changeRamForETH(aboveLiquidity);
    }

    function test_ChangeRamForETHRevertsWhenTransferFromReturnsFalse() public {
        _mockTokenTransfer(ONE_RAM, false);

        vm.expectRevert("Nao foi possivel transferir os RAM's para o market");
        vm.prank(PLAYER);
        exchange.changeRamForETH(ONE_RAM);
    }

    function _mockTokenTransfer(uint256 amount, bool succeeds) private returns (bytes memory transfer) {
        vm.mockCall(TOKEN, abi.encodeCall(IRAMToken.allowance, (PLAYER, address(exchange))), abi.encode(amount));
        transfer = abi.encodeCall(IRAMToken.transferFrom, (PLAYER, address(exchange), amount));
        vm.mockCall(TOKEN, transfer, abi.encode(succeeds));
    }
}
