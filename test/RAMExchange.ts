import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { isAddressEqual, parseAbi, parseEventLogs } from "viem";

const exchangeEventAbi = parseAbi([
  "event ExchangeRealizado(address indexed usuario, uint256 quantidadeRam, uint256 valorEth)",
]);

describe("RAMExchange integration", async function () {
  const { viem, networkHelpers } = await network.create();
  const publicClient = await viem.getPublicClient();
  const [admin, player] = await viem.getWalletClients();

  const rateWeiPerToken = 1_000_000_000_000_000n; // 0.001 ETH per RAM
  const initialLiquidity = 100_000_000_000_000_000n; // 0.1 ETH

  async function deployExchange() {
    const token = await viem.deployContract("RAMToken");
    await token.write.setSalasAutorizadas([admin.account.address, true]);
    const exchange = await viem.deployContract(
      "RAMExchange",
      [token.address, rateWeiPerToken],
      { value: initialLiquidity },
    );
    return { token, exchange };
  }

  it("burns RAM, pays ETH, and emits ExchangeRealizado captured from receipt", async function () {
    const { token, exchange } = await networkHelpers.loadFixture(deployExchange);

    const swapAmount = 2n * 10n ** 18n; // 2 RAM
    const expectedEth = 2n * rateWeiPerToken;

    await token.write.issueToken([player.account.address, swapAmount]);
    await token.write.approve([exchange.address, swapAmount], { account: player.account });

    const swapPromise = exchange.write.changeRamForETH([swapAmount], { account: player.account });
    await viem.assertions.balancesHaveChanged(swapPromise, [
      { address: player.account.address, amount: expectedEth },
      { address: exchange.address, amount: -expectedEth },
    ]);

    const swapHash = await swapPromise;
    const receipt = await publicClient.waitForTransactionReceipt({ hash: swapHash });

    const event = parseEventLogs({
      abi: exchangeEventAbi,
      eventName: "ExchangeRealizado",
      logs: receipt.logs,
    }).find(
      (log) =>
        isAddressEqual(log.address, exchange.address) &&
        isAddressEqual(log.args.usuario, player.account.address) &&
        log.args.quantidadeRam === swapAmount,
    );

    assert.ok(event, "ExchangeRealizado event should be captured in receipt");
    assert.equal(event.args.valorEth, expectedEth);
    assert.equal(await token.read.balanceOf([player.account.address]), 0n);
    assert.equal(await token.read.totalSupply(), 0n);
  });
});
