import { XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import exchangeIcon from "../../exchange-svgrepo-com.svg";
import { formatAmount, getSwapQuote } from "./economy";
import type { ExchangeQuote } from "./economy";

export interface SwapFeedback {
  text: string;
  kind?: "error" | "success";
}

interface SwapDialogProps {
  balance: bigint;
  ethBalance: bigint;
  decimals: number;
  quote?: ExchangeQuote;
  error?: string;
  busy: boolean;
  updating: boolean;
  feedback?: SwapFeedback;
  onDismiss: () => void;
  onEdit: () => void;
  onSwap: (amount: bigint) => Promise<{ ramAmount: bigint; ethAmount: bigint; blockNumber: bigint } | undefined>;
}

export function SwapDialog({
  balance, ethBalance, decimals, quote, error, busy, updating, feedback, onDismiss, onEdit, onSwap,
}: SwapDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState("");
  const preview = quote ? getSwapQuote(amount, decimals, balance, quote) : undefined;
  const validation = error || preview?.error;
  const message = busy || feedback?.kind === "success" ? feedback : validation
    ? { text: validation, kind: "error" } : feedback;
  const canSwap = Boolean(preview?.amount) && !validation && !busy && !updating;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    inputRef.current?.focus();
    return () => dialog.close();
  }, []);

  function dismiss() {
    if (!busy) onDismiss();
  }

  function edit(value: string) {
    setAmount(value);
    onEdit();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || !canSwap) return;
    if (await onSwap(preview.amount) !== undefined) setAmount("");
  }

  return (
    <dialog
      id="swap-modal"
      ref={dialogRef}
      className="swap-dialog"
      aria-labelledby="swap-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div className="swap-modal">
        <div className="swap-modal-header">
          <h2 id="swap-modal-title" className="swap-modal-title">
            <span className="swap-modal-title-badge" aria-hidden="true">
              <img src={exchangeIcon} alt="" />
            </span>
            Trocar RAM por ETH
          </h2>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Fechar janela de troca" disabled={busy} onClick={dismiss}>
            <XIcon aria-hidden="true" />
          </Button>
        </div>
        <div className="swap-info-box">
          <div className="swap-info-row">
            <span>Saldo RAM disponível</span>
            <span className="swap-info-value swap-info-value--ram">{formatAmount(balance, decimals)} RAM</span>
          </div>
          <div className="swap-info-row">
            <span>Saldo ETH na carteira</span>
            <span className="swap-info-value swap-info-value--eth">{formatAmount(ethBalance, 18)} ETH</span>
          </div>
          <div className="swap-info-row">
            <span>Cotação RAM/ETH</span>
            <span className="swap-info-value">{quote ? `1 RAM = ${formatAmount(quote.rate, 18)} ETH` : "Indisponível"}</span>
          </div>
          <div className="swap-info-row">
            <span>Liquidez do Exchange</span>
            <span className="swap-info-value swap-info-value--eth">
              {quote ? `${formatAmount(quote.liquidity, 18)} ETH` : "Indisponível"}
            </span>
          </div>
        </div>
        <form className="swap-form" noValidate onSubmit={submit}>
          <label htmlFor="swap-ram-input" className="swap-field-label">
            Valor de RAM a ser trocado
          </label>
          <div className="swap-input-group">
            <input
              id="swap-ram-input"
              ref={inputRef}
              className="swap-input"
              type="text"
              inputMode="decimal"
              placeholder="Digite a quantidade de RAM"
              value={amount}
              disabled={busy}
              onChange={(event) => edit(event.currentTarget.value)}
            />
            <Button type="button" variant="outline" className="h-auto" disabled={busy || balance === 0n} onClick={() => {
              edit(formatAmount(balance, decimals));
              inputRef.current?.focus();
            }}>Máx</Button>
          </div>
          <div className="swap-preview">
            <span>Você receberá</span>
            <strong>{preview ? `${formatAmount(preview.eth, 18)} ETH` : "—"}</strong>
          </div>
          <Button className="w-full" type="submit" disabled={!canSwap}>
            Confirmar troca
          </Button>
        </form>
        <p id="swap-feedback" className={`swap-feedback${message?.kind ? ` swap-feedback--${message.kind}` : ""}`} role="status">
          {message?.text}
        </p>
      </div>
    </dialog>
  );
}
