import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Address } from "viem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gameChain } from "../contract-client";
import type { useAdminTransaction } from "./useAdminTransaction";

export function AdminPanel({ title, address, children }: { title: string; address: Address; children: ReactNode }) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="grid min-w-0 gap-5 rounded-xl border bg-card p-5 text-card-foreground">
      <header className="min-w-0">
        <h2 id={heading} className="font-semibold">{title}</h2>
        <code className="text-xs text-muted-foreground wrap-anywhere">{address}</code>
      </header>
      {children}
    </section>
  );
}

export function AdminConfirmation({ title, target, children, onCancel, onConfirm }: {
  title: string;
  target: Address;
  children: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={id}
      className="m-auto w-[min(30rem,calc(100%-2rem))] rounded-xl border bg-card p-5 text-card-foreground backdrop:bg-black/70"
      onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <div className="grid gap-4">
        <h2 id={id} className="text-lg font-semibold">{title}</h2>
        <dl className="grid gap-2 text-sm">
          <div><dt className="text-muted-foreground">Rede</dt><dd>{gameChain.name} ({gameChain.id})</dd></div>
          <div><dt className="text-muted-foreground">Contrato</dt><dd className="font-mono wrap-anywhere">{target}</dd></div>
        </dl>
        {children}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" type="button" autoFocus onClick={onCancel}>Cancelar</Button>
          <Button type="button" onClick={onConfirm}>Confirmar na carteira</Button>
        </div>
      </div>
    </dialog>
  );
}

export function AdminReadError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <p role="alert" className="min-w-0 wrap-anywhere">{error}</p>
      <Button size="sm" variant="outline" type="button" onClick={onRetry}>Tentar novamente</Button>
    </div>
  );
}

export function AdminTransactionStatus({ action }: { action: ReturnType<typeof useAdminTransaction> }) {
  const { pending, feedback, receiptError } = action;
  const [recoveryHash, setRecoveryHash] = useState("");
  const [reviewDiscard, setReviewDiscard] = useState(false);
  const missingHash = pending?.phase === "unverified";
  const canRecover = missingHash || (pending?.phase === "submitted" && receiptError);

  function recover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void action.recover(recoveryHash.trim());
  }

  return (
    <div className="grid gap-2 text-sm empty:hidden">
      {pending?.phase === "preparing" ? <p role="status">Simulando a operação…</p> : null}
      {pending?.phase === "signing" ? <p role="status">Confirme a operação na carteira…</p> : null}
      {pending?.phase === "submitted" ? (
        <div className="grid gap-2">
          <p role="status">{receiptError ? "Confirmação indisponível. O envio continua em acompanhamento." : "Aguardando confirmação na rede…"}</p>
          <code className="wrap-anywhere">{pending.hash}</code>
          {receiptError ? <Button className="justify-self-start" variant="outline" type="button" onClick={action.retry}>Consultar confirmação</Button> : null}
        </div>
      ) : null}
      {canRecover ? (
        <div className="grid gap-2">
          <p role="status">{missingHash ? "Confira no histórico da carteira se a operação foi enviada."
            : "Se a carteira mostrar um hash substituto, informe-o para retomar a consulta."}</p>
          <form onSubmit={recover} className="flex flex-wrap items-end gap-2">
            <label className="grid min-w-0 flex-1 gap-1">
              Hash da transação
              <Input value={recoveryHash} onChange={(event) => setRecoveryHash(event.currentTarget.value)} />
            </label>
            <Button type="submit" variant="outline" disabled={!recoveryHash.trim()}>Consultar hash</Button>
          </form>
        </div>
      ) : null}
      {missingHash ? (
        reviewDiscard ? (
            <Button className="justify-self-start" variant="outline" type="button" onClick={() => {
              setReviewDiscard(false);
              action.discardUnverified();
            }}>Conferi na carteira que o envio não ocorreu</Button>
        ) : <Button className="justify-self-start" variant="ghost" type="button" onClick={() => setReviewDiscard(true)}>Liberar após verificar a carteira</Button>
      ) : null}
      {feedback ? (
        <div role={feedback.error ? "alert" : "status"} className="min-w-0 wrap-anywhere">
          <p>{feedback.message}</p>
          {feedback.hash ? <code>{feedback.hash}</code> : null}
        </div>
      ) : null}
    </div>
  );
}
