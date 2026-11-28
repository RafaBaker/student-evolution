import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import exchangeIcon from "../../exchange-svgrepo-com.svg";
import { formatEth, getSwapQuote, MILLI_ETH_PER_RAM } from "./economy";
import type { Balance } from "./economy";

interface SwapDialogProps {
  open: boolean;
  balance: Balance;
  onDismiss: () => void;
  onSwap: (amount: string) => { amount: number; milliEth: number } | null;
}

export function SwapDialog({ open, balance, onDismiss, onSwap }: SwapDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState("");
  const [feedback, setFeedback] = useState<{ text: string; kind: "error" | "success" }>();
  const quote = getSwapQuote(amount, balance.ram);
  const message = quote.error ? { text: quote.error, kind: "error" } : feedback;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dialog.showModal();
    inputRef.current?.focus();
    return () => dialog.close();
  }, [open]);

  function dismiss() {
    setFeedback(undefined);
    onDismiss();
  }

  function useMax() {
    if (balance.ram === 0) {
      setAmount("");
      setFeedback({ text: "Você ainda não possui RAM disponível para trocar.", kind: "error" });
      return;
    }
    setAmount(String(balance.ram));
    setFeedback(undefined);
    inputRef.current?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = onSwap(amount);
    if (!result) return;
    setAmount("");
    setFeedback({
      text: `Troca concluída! ${result.amount} RAM por ${formatEth(result.milliEth)}.`,
      kind: "success",
    });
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
          <button className="swap-close-btn" type="button" aria-label="Fechar janela de troca" onClick={dismiss}>
            ×
          </button>
        </div>
        <div className="swap-info-box">
          <div className="swap-info-row">
            <span>Saldo RAM disponível</span>
            <span className="swap-info-value swap-info-value--ram">{balance.ram} RAM</span>
          </div>
          <div className="swap-info-row">
            <span>Saldo ETH na carteira</span>
            <span className="swap-info-value swap-info-value--eth">{formatEth(balance.milliEth)}</span>
          </div>
          <div className="swap-info-row">
            <span>Cotação RAM/ETH</span>
            <span className="swap-info-value">1 RAM = {formatEth(MILLI_ETH_PER_RAM)}</span>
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
              type="number"
              min="1"
              step="1"
              max={Math.max(1, balance.ram)}
              inputMode="numeric"
              placeholder="Digite a quantidade de RAM"
              value={amount}
              onChange={(event) => {
                setAmount(event.currentTarget.value);
                setFeedback(undefined);
              }}
            />
            <button className="swap-max-btn" type="button" onClick={useMax}>Máx</button>
          </div>
          <div className="swap-preview">
            <span>Você receberá</span>
            <strong>{formatEth(quote.milliEth)}</strong>
          </div>
          <button className="shop-btn" type="submit" disabled={!quote.amount || Boolean(quote.error)}>
            Confirmar Troca
          </button>
        </form>
        <p id="swap-feedback" className={`swap-feedback${message ? ` swap-feedback--${message.kind}` : ""}`} aria-live="polite">
          {message?.text}
        </p>
      </div>
    </dialog>
  );
}
