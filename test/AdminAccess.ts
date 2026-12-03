import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readAdminPermissions } from "../game/src/admin/admin-access.js";
import { network } from "hardhat";

describe("Admin permissions", async function () {
  const { viem } = await network.create();
  const [tokenAdmin, exchangeAdmin, player] = await viem.getWalletClients();
  const token = await viem.deployContract("RAMToken");
  const exchange = await viem.deployContract("RAMExchange", [token.address, 1n], { client: { wallet: exchangeAdmin } });
  const readPermissions = (account: typeof player.account.address) =>
    readAdminPermissions(account, () => token.read.admin(), () => exchange.read.admin());

  it("grants permissions independently from the deployed contracts", async function () {
    assert.deepEqual(await readPermissions(tokenAdmin.account.address), { token: true, exchange: false });
    assert.deepEqual(await readPermissions(exchangeAdmin.account.address), { token: false, exchange: true });
    assert.deepEqual(await readPermissions(player.account.address), { token: false, exchange: false });
  });

  it("keeps a confirmed permission when the other admin read fails", async function () {
    const permissions = await readAdminPermissions(tokenAdmin.account.address, () => token.read.admin(), async () => {
      throw new Error("RPC indisponível");
    });
    assert.deepEqual(permissions, { token: true, exchange: undefined });
  });
});
