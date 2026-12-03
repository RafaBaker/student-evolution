import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { zeroAddress } from "viem";
import { isRegisteredIssuer, parseIssuerAddress } from "../game/src/admin/token-admin-rules.js";

describe("Admin token operations", async function () {
  const { viem } = await network.create();
  const [, player, legacyIssuer] = await viem.getWalletClients();
  const token = await viem.deployContract("RAMToken");
  const factory = await viem.deployContract("CFactory", [token.address, [1n, 2n]]);
  await factory.write.createClassroom({ account: player.account });
  const [room] = await factory.read.getClassrooms([player.account.address]);
  const registered = (issuer: typeof room, gameToken = token.address) =>
    isRegisteredIssuer(issuer, gameToken, () => factory.read.ramToken(), (address) => factory.read.classroomOwner([address]));

  it("only accepts nonzero Ethereum addresses and recognizes rooms from the game factory", async function () {
    assert.equal(parseIssuerAddress(zeroAddress), undefined);
    assert.equal(parseIssuerAddress("0x1234"), undefined);
    assert.ok(parseIssuerAddress(` ${room} `));
    assert.equal(await registered(room), true);
    assert.equal(await registered(legacyIssuer.account.address), false);
    await assert.rejects(registered(room, legacyIssuer.account.address), /outro token/);
  });

  it("links an unconfigured token and revokes manual authorization without disabling normal room emission", async function () {
    assert.equal(await token.read.trustedFactory(), zeroAddress);
    await token.write.setTrustedFactory([factory.address]);
    assert.equal((await token.read.trustedFactory()).toLowerCase(), factory.address.toLowerCase());
    await viem.assertions.revert(token.write.setTrustedFactory([factory.address]));

    await token.write.setSalasAutorizadas([legacyIssuer.account.address, true]);
    await token.write.setSalasAutorizadas([room, true]);
    await token.write.setSalasAutorizadas([legacyIssuer.account.address, false]);
    await token.write.setSalasAutorizadas([room, false]);
    assert.equal(await token.read.salasAutorizadas([legacyIssuer.account.address]), false);
    assert.equal(await token.read.salasAutorizadas([room]), false);
    await factory.write.claimRewards([room], { account: player.account });
    assert.ok(await token.read.balanceOf([player.account.address]) > 0n);
  });
});
