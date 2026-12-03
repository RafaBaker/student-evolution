import type { Hash } from "viem";
import type { AdminTransaction } from "./admin-transaction";

export type PendingTransaction = { transaction: AdminTransaction; nonceFloor?: number } & (
  { phase: "preparing" | "signing" | "unverified" } | { phase: "submitted"; hash: Hash; nonce?: number }
);

const transactions = new Map<string, PendingTransaction | null>();
const listeners = new Set<() => void>();

export function subscribePendingTransactions(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function readPendingTransaction(key: string) {
  if (!transactions.has(key)) {
    let pending: PendingTransaction | null = null;
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) pending = JSON.parse(saved);
    } catch {
      // The in-memory lock remains available if the browser blocks session storage.
    }
    transactions.set(key, pending);
  }
  return transactions.get(key) ?? null;
}

export function writePendingTransaction(key: string, pending: PendingTransaction | null) {
  transactions.set(key, pending);
  try {
    if (pending === null) sessionStorage.removeItem(key);
    else if (pending.phase !== "preparing") {
      sessionStorage.setItem(key, JSON.stringify(pending.phase === "signing" ? { ...pending, phase: "unverified" } : pending));
    }
  } catch {
    // Keep the in-memory lock until the request settles.
  }
  listeners.forEach((listener) => listener());
}
