import { useState, type FormEvent } from "react";
import { encodeFunctionData, formatEther, isAddressEqual, type Address } from "viem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { assertGameRpcNetwork, exchangeAbi, getExchangeAddress, publicClient, ramTokenAddress } from "../contract-client";
import { AdminConfirmation, AdminPanel, AdminReadError, AdminTransactionStatus } from "./AdminControls";
import { parseDepositAmount } from "./admin-transaction";
import { useAdminRead } from "./useAdminRead";
import { useAdminTransaction } from "./useAdminTransaction";

const exchange = getExchangeAddress();

async function assertExchangeToken() {
  const linkedToken = await publicClient.readContract({ address: exchange, abi: exchangeAbi, functionName: "methods" });
  if (!isAddressEqual(linkedToken, ramTokenAddress)) throw new Error("O RAMExchange usa outro token RAM.");
}

async function readLiquidity(blockNumber?: bigint) {
  await assertGameRpcNetwork();
  const [balance] = await Promise.all([publicClient.getBalance({ address: exchange, blockNumber }), assertExchangeToken()]);
  return balance;
}

export function ExchangeAdmin({ account }: { account: Address }) {
  const [input, setInput] = useState("");
  const [review, setReview] = useState<bigint>();
  const action = useAdminTransaction(account, exchange);
  const balance = useAdminRead(readLiquidity, action.feedback?.blockNumber);
  const amount = parseDepositAmount(input);
  const invalid = input.trim() !== "" && amount === undefined;

  function openReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amount !== undefined && balance.value !== undefined && !action.pending) setReview(amount);
  }

  function confirm(amount: bigint) {
    setReview(undefined);
    setInput("");
    void action.submit({
      from: account,
      to: exchange,
      input: encodeFunctionData({ abi: exchangeAbi, functionName: "depositarLiquidez" }),
      value: amount.toString(),
    }, assertExchangeToken);
  }

  return (
    <AdminPanel title="RAMExchange" address={exchange}>
      {balance.error ? <AdminReadError error={balance.error} onRetry={balance.retry} /> : (
        <p className="text-sm">Reserva do Exchange <strong>{balance.value === undefined ? "Carregando…" : `${formatEther(balance.value)} ETH`}</strong></p>
      )}
      <form onSubmit={openReview} className="grid gap-3">
        <label className="grid gap-2 text-sm" data-invalid={invalid || undefined}>
          Valor do depósito em ETH
          <Input value={input} inputMode="decimal" placeholder="0,05" disabled={!!action.pending}
            aria-invalid={invalid || undefined} aria-describedby={invalid ? "deposit-amount-error" : undefined}
            onChange={(event) => setInput(event.currentTarget.value)} />
        </label>
        {invalid ? <p id="deposit-amount-error" className="text-sm text-destructive">Informe um valor positivo com até 18 casas decimais.</p> : null}
        <Button className="justify-self-start" type="submit" disabled={amount === undefined || balance.value === undefined || !!action.pending}>Depositar liquidez</Button>
      </form>
      <AdminTransactionStatus action={action} />
      {review !== undefined ? (
        <AdminConfirmation title="Confirmar depósito de liquidez" target={exchange} onCancel={() => setReview(undefined)} onConfirm={() => confirm(review)}>
          <p className="text-sm">Depositar <strong>{formatEther(review)} ETH</strong> na reserva do Exchange.</p>
        </AdminConfirmation>
      ) : null}
    </AdminPanel>
  );
}
