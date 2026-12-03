import { isAddressEqual, maxUint256, parseEther, type Address, type Hex } from "viem";

export type AdminTransaction = { from: Address; to: Address; input: Hex; value: string };

type MinedTransaction = {
  from: Address;
  to: Address | null;
  input: Hex;
  value: bigint;
};

export function matchesAdminTransaction(expected: AdminTransaction, actual: MinedTransaction) {
  return actual.to !== null && isAddressEqual(actual.from, expected.from) && isAddressEqual(actual.to, expected.to)
    && actual.input.toLowerCase() === expected.input.toLowerCase() && actual.value.toString() === expected.value;
}

export function matchesAdminRecovery(expected: AdminTransaction, actual: MinedTransaction & { nonce: number },
  { nonce, nonceFloor }: { nonce?: number; nonceFloor?: number }) {
  if (nonce !== undefined) return isAddressEqual(expected.from, actual.from) && nonce === actual.nonce;
  return nonceFloor !== undefined && actual.nonce >= nonceFloor && matchesAdminTransaction(expected, actual);
}

export function parseDepositAmount(raw: string) {
  const value = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,18})?$/.test(value)) return undefined;
  const amount = parseEther(value);
  return amount > 0n && amount <= maxUint256 ? amount : undefined;
}

export async function readAfterAdminReceipt<T>(read: (blockNumber?: bigint) => Promise<T>,
  readLatestBlock: () => Promise<bigint>, receiptBlock?: bigint) {
  if (receiptBlock === undefined) return read();
  const latest = await readLatestBlock();
  return read(latest < receiptBlock ? receiptBlock : latest);
}
