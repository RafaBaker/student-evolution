import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BaseError, UserRejectedRequestError, isHash, type Address, type Hash } from "viem";
import { assertGameRpcNetwork, gameChain, publicClient } from "../contract-client";
import { getRoomWallet, roomErrorMessage } from "../room-service";
import type { AdminTransaction } from "./admin-transaction";
import { matchesAdminRecovery, matchesAdminTransaction } from "./admin-transaction";
import { readPendingTransaction, subscribePendingTransactions, writePendingTransaction } from "./admin-pending";

type TransactionFeedback = { message: string; error?: boolean; hash?: Hash; blockNumber?: bigint };

export function useAdminTransaction(account: Address, target: Address) {
  const key = `student_evolution_admin_tx_v1:${gameChain.id}:${account.toLowerCase()}:${target.toLowerCase()}`;
  const pending = useSyncExternalStore(subscribePendingTransactions, () => readPendingTransaction(key));
  const [feedback, setFeedback] = useState<TransactionFeedback>();
  const [receiptError, setReceiptError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const lifetime = useRef<AbortController>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, [key]);

  useEffect(() => {
    if (pending?.phase !== "submitted") return;
    const { hash, transaction, nonce, nonceFloor } = pending;
    const controller = new AbortController();
    const { signal } = controller;

    async function verifyReceipt() {
      await assertGameRpcNetwork();
      signal.throwIfAborted();
      if (nonce === undefined) {
        const sent = await publicClient.getTransaction({ hash }).catch(() => undefined);
        signal.throwIfAborted();
        if (sent && matchesAdminTransaction(transaction, sent)) {
          writePendingTransaction(key, { phase: "submitted", transaction, hash, nonceFloor, nonce: sent.nonce });
          return;
        }
      }
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        timeout: 45_000,
        signal,
        replacement: nonce === undefined ? undefined : {
          from: transaction.from, to: transaction.to, input: transaction.input, value: BigInt(transaction.value), nonce,
        },
      });
      const mined = await publicClient.getTransaction({ hash: receipt.transactionHash });
      signal.throwIfAborted();

      const matches = matchesAdminTransaction(transaction, mined);
      const success = matches && receipt.status === "success";
      setFeedback({
        message: success ? "Transação confirmada." : matches
          ? "A transação foi revertida." : "A transação foi substituída por outra operação.",
        error: !success,
        hash: receipt.transactionHash,
        blockNumber: success ? receipt.blockNumber : undefined,
      });
      writePendingTransaction(key, null);
    }

    void verifyReceipt().catch(() => {
      if (!signal.aborted) setReceiptError(true);
    });
    return () => controller.abort();
  }, [key, pending, attempt]);

  async function submit(transaction: AdminTransaction, validate: () => Promise<void>) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || readPendingTransaction(key)) return;
    setFeedback(undefined);
    setReceiptError(false);
    writePendingTransaction(key, { phase: "preparing", transaction });
    let signing = false;
    let nonceFloor: number | undefined;

    try {
      await assertGameRpcNetwork();
      await validate();
      signal.throwIfAborted();
      const value = BigInt(transaction.value);
      await publicClient.call({ account, to: transaction.to, data: transaction.input, value });
      nonceFloor = await publicClient.getTransactionCount({ address: account, blockTag: "pending" });
      const wallet = await getRoomWallet(account, signal, "A conta ou rede mudou. Reconecte a carteira para continuar.");
      signing = true;
      writePendingTransaction(key, { phase: "signing", transaction, nonceFloor });
      const hash = await wallet.sendTransaction({ account, to: transaction.to, data: transaction.input, value, chain: gameChain });
      writePendingTransaction(key, { phase: "submitted", transaction, hash, nonceFloor });
    } catch (error) {
      const rejected = error instanceof BaseError && error.walk((cause) => cause instanceof UserRejectedRequestError);
      writePendingTransaction(key, signing && !rejected ? { phase: "unverified", transaction, nonceFloor } : null);
      if (!signal.aborted) {
        setFeedback({ message: rejected ? "Confirmação cancelada na carteira."
          : roomErrorMessage(error, "Não foi possível enviar a transação."), error: true });
      }
    }
  }

  async function recover(hash: string) {
    const previous = readPendingTransaction(key);
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || !previous || (previous.phase !== "unverified" && previous.phase !== "submitted")) return;
    try {
      if (!isHash(hash)) throw new Error("Informe um hash de transação válido.");
      await assertGameRpcNetwork();
      const sent = await publicClient.getTransaction({ hash });
      const nonce = previous.phase === "submitted" ? previous.nonce : undefined;
      if (!matchesAdminRecovery(previous.transaction, sent, { nonce, nonceFloor: previous.nonceFloor })) {
        throw new Error("O hash pertence a outro envio.");
      }
      if (signal.aborted || readPendingTransaction(key) !== previous) return;
      setReceiptError(false);
      setFeedback(undefined);
      writePendingTransaction(key, { ...previous, phase: "submitted", hash, nonce: sent.nonce });
    } catch (error) {
      if (!signal.aborted) setFeedback({ message: roomErrorMessage(error, "Não foi possível consultar o hash."), error: true });
    }
  }

  return {
    pending,
    feedback,
    receiptError,
    submit,
    recover,
    retry() {
      setReceiptError(false);
      setAttempt((current) => current + 1);
    },
    discardUnverified() {
      if (readPendingTransaction(key)?.phase !== "unverified") return;
      setFeedback(undefined);
      writePendingTransaction(key, null);
    },
  };
}
