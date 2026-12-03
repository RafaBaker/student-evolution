import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchesAdminTransaction, parseDepositAmount, type AdminTransaction } from "../game/src/admin/admin-transaction.js";

describe("Admin transactions", function () {
  it("converts exact ETH amounts and rejects nonpositive, overprecise and nondecimal input", function () {
    assert.equal(parseDepositAmount("0,000000000000000001"), 1n);
    assert.equal(parseDepositAmount("1.25"), 1_250_000_000_000_000_000n);
    for (const value of ["", "0", "-1", "0.0000000000000000009", "1e2", "1,2.5"]) {
      assert.equal(parseDepositAmount(value), undefined, value);
    }
  });

  it("only recognizes a mined transaction that preserves the approved operation", function () {
    const approved = {
      from: "0xF39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      to: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
      input: "0x12345678",
      value: "1000000000000000000",
    } satisfies AdminTransaction;
    const mined = { ...approved, value: BigInt(approved.value) };
    assert.equal(matchesAdminTransaction(approved, mined), true);
    assert.equal(matchesAdminTransaction(approved, { ...mined, to: approved.from }), false);
    assert.equal(matchesAdminTransaction(approved, { ...mined, from: approved.to }), false);
    assert.equal(matchesAdminTransaction(approved, { ...mined, input: "0x" }), false);
    assert.equal(matchesAdminTransaction(approved, { ...mined, value: 0n }), false);
  });
});
