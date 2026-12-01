import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { isAddressEqual, parseAbi, parseEventLogs } from "viem";

const classroomEventAbi = parseAbi([
  "event PurchasedStudent(address indexed player, address classroom, uint256 level)",
]);

describe("BuyStudent integration", async function () {
  const { viem, networkHelpers } = await network.create();
  const publicClient = await viem.getPublicClient();
  const [, player] = await viem.getWalletClients();

  async function deployGame() {
    const token = await viem.deployContract("RAMToken");
    const factory = await viem.deployContract("CFactory", [
      token.address,
      [10_000_000_000_000_000n, 30_000_000_000_000_000n, 80_000_000_000_000_000n],
    ]);
    await token.write.setTrustedFactory([factory.address]);

    const createHash = await factory.write.createClassroom({ account: player.account });
    const createReceipt = await publicClient.waitForTransactionReceipt({ hash: createHash });
    const [created] = parseEventLogs({
      abi: factory.abi,
      eventName: "ClassroomCreated",
      logs: createReceipt.logs,
    });
    assert.ok(created, "ClassroomCreated event should be emitted");

    const classroom = await viem.getContractAt("Classroom", created.args.classroom);
    return { token, factory, classroom };
  }

  it("captures PurchasedStudent event from receipt after approve + buyStudent", async function () {
    const { token, factory, classroom } = await networkHelpers.loadFixture(deployGame);

    const price = await classroom.read.studentsPrice([1]);
    assert.equal(price, 10n ** 18n);

    // 2 initial students produce 0.02 RAM/s -> 100s yields 2 RAM
    await networkHelpers.time.increase(100);
    await factory.write.claimRewards([classroom.address], { account: player.account });

    const balanceBefore = await token.read.balanceOf([player.account.address]);
    assert.ok(balanceBefore >= price);

    await token.write.approve([classroom.address, price], { account: player.account });
    const buyHash = await factory.write.buyStudent([classroom.address, 1], { account: player.account });
    const receipt = await publicClient.waitForTransactionReceipt({ hash: buyHash });

    const event = parseEventLogs({
      abi: classroomEventAbi,
      eventName: "PurchasedStudent",
      logs: receipt.logs,
    }).find(
      (log) =>
        isAddressEqual(log.address, classroom.address) &&
        isAddressEqual(log.args.player, player.account.address) &&
        isAddressEqual(log.args.classroom, classroom.address) &&
        log.args.level === 1n,
    );

    assert.ok(event, "PurchasedStudent event should be captured in transaction receipt");
    assert.equal(await classroom.read.studentsByLevel([1]), 3n);
    assert.equal(await token.read.balanceOf([player.account.address]), balanceBefore - price);
    assert.equal(await classroom.read.productionRate(), 30_000_000_000_000_000n);
  });
});
