import { isAddressEqual, maxUint256, parseEther, type Address, type Hex } from "viem";

export type AdminTransaction = { from: Address; to: Address; input: Hex; value: string };

export function matchesAdminTransaction(expected: AdminTransaction, actual: {
  from: Address;
  to: Address | null;
  input: Hex;
  value: bigint;
}) {
  return actual.to !== null && isAddressEqual(actual.from, expected.from) && isAddressEqual(actual.to, expected.to)
    && actual.input.toLowerCase() === expected.input.toLowerCase() && actual.value.toString() === expected.value;
}

export function parseDepositAmount(raw: string) {
  const value = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,18})?$/.test(value)) return undefined;
  const amount = parseEther(value);
  return amount > 0n && amount <= maxUint256 ? amount : undefined;
}
