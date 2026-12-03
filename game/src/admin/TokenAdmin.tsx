import { useCallback, useState, type FormEvent } from "react";
import { encodeFunctionData, isAddressEqual, zeroAddress, type Address } from "viem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { assertGameRpcNetwork, factoryAbi, factoryAddress, publicClient, ramTokenAbi, ramTokenAddress } from "../contract-client";
import { AdminConfirmation, AdminPanel, AdminReadError, AdminTransactionStatus } from "./AdminControls";
import { isRegisteredIssuer, parseIssuerAddress } from "./token-admin-rules";
import { useAdminRead } from "./useAdminRead";
import { useAdminTransaction } from "./useAdminTransaction";

const token = { address: ramTokenAddress, abi: ramTokenAbi } as const;
const factory = { address: factoryAddress, abi: factoryAbi } as const;

function readFactoryToken() {
  return publicClient.readContract({ ...factory, functionName: "ramToken" });
}

function readOwner(room: Address) {
  return publicClient.readContract({ ...factory, functionName: "classroomOwner", args: [room] });
}

async function readTrustedFactory(blockNumber?: bigint) {
  await assertGameRpcNetwork();
  return publicClient.readContract({ ...token, functionName: "trustedFactory", blockNumber });
}

async function readAuthorization(room: Address, blockNumber?: bigint) {
  await assertGameRpcNetwork();
  return publicClient.readContract({ ...token, functionName: "salasAutorizadas", args: [room], blockNumber });
}

async function validateLink() {
  if (!isAddressEqual(await readFactoryToken(), ramTokenAddress)) throw new Error("A CFactory usa outro token RAM.");
}

type TokenOperation = { kind: "factory" } | { kind: "authorization"; room: Address; grant: boolean };

export function TokenAdmin({ account }: { account: Address }) {
  const action = useAdminTransaction(account, ramTokenAddress);
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState<Address>();
  const [review, setReview] = useState<TokenOperation>();
  const inputAddress = parseIssuerAddress(input);
  const invalid = input.trim() !== "" && inputAddress === undefined;

  const trusted = useAdminRead(readTrustedFactory, action.feedback?.blockNumber);
  const lookup = useCallback(async (blockNumber?: bigint) => selected ? readAuthorization(selected, blockNumber) : undefined, [selected]);
  const authorization = useAdminRead(lookup, action.feedback?.blockNumber);
  const issuer = authorization.value === false ? selected : undefined;
  const checkRegistration = useCallback(async () => {
    if (!issuer) return undefined;
    await assertGameRpcNetwork();
    return isRegisteredIssuer(issuer, ramTokenAddress, readFactoryToken, readOwner);
  }, [issuer]);
  const registration = useAdminRead(checkRegistration);
  const linked = trusted.value && !isAddressEqual(trusted.value, zeroAddress);

  function consult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inputAddress) {
      setSelected(inputAddress);
      authorization.retry();
    }
  }

  function confirm(operation: TokenOperation) {
    setReview(undefined);
    if (operation.kind === "factory") {
      void action.submit({
        from: account,
        to: ramTokenAddress,
        input: encodeFunctionData({ abi: ramTokenAbi, functionName: "setTrustedFactory", args: [factoryAddress] }),
        value: "0",
      }, validateLink);
      return;
    }

    const { room, grant } = operation;
    void action.submit({
      from: account,
      to: ramTokenAddress,
      input: encodeFunctionData({ abi: ramTokenAbi, functionName: "setSalasAutorizadas", args: [room, grant] }),
      value: "0",
    }, async () => {
      if (grant && !await isRegisteredIssuer(room, ramTokenAddress, readFactoryToken, readOwner)) {
        throw new Error("O endereço deve ser de uma sala registrada na CFactory do jogo.");
      }
      if (await readAuthorization(room) === grant) throw new Error("A autorização manual já está nesse estado.");
    });
  }

  return (
    <AdminPanel title="RAMToken" address={ramTokenAddress}>
      <section className="grid gap-2 border-t pt-4 text-sm" aria-labelledby="trusted-factory-title">
        <h3 id="trusted-factory-title" className="font-semibold">Factory confiável</h3>
        {trusted.error ? <AdminReadError error={trusted.error} onRetry={trusted.retry} /> : null}
        {trusted.value === undefined && !trusted.error ? <p role="status">Consultando o vínculo…</p> : null}
        {linked ? <p>Vinculada a <code className="wrap-anywhere">{trusted.value}</code>.</p> : null}
        {trusted.value && !linked ? (
          <>
            <p>Factory do jogo <code className="wrap-anywhere">{factoryAddress}</code></p>
            <Button className="justify-self-start" type="button" disabled={!!action.pending} onClick={() => setReview({ kind: "factory" })}>
              Vincular Factory do jogo
            </Button>
          </>
        ) : null}
      </section>
      <section className="grid gap-3 border-t pt-4 text-sm" aria-labelledby="manual-authorization-title">
        <h3 id="manual-authorization-title" className="font-semibold">Autorização manual de emissão</h3>
        <p className="text-muted-foreground">A autorização manual permite emitir RAM para terceiros.</p>
        <form onSubmit={consult} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-2" data-invalid={invalid || undefined}>
            Endereço da sala ou emissor
            <Input value={input} placeholder="0x…" autoComplete="off" spellCheck={false} aria-invalid={invalid || undefined}
              aria-describedby={invalid ? "issuer-address-error" : undefined} onChange={(event) => {
                setInput(event.currentTarget.value);
                setSelected(undefined);
              }} />
          </label>
          <Button type="submit" variant="outline" disabled={!inputAddress}>Consultar autorização</Button>
          {invalid ? <p id="issuer-address-error" className="basis-full text-destructive">Informe um endereço Ethereum válido e diferente de zero.</p> : null}
        </form>
        {selected ? (
          <div className="grid gap-2">
            {authorization.error ? <AdminReadError error={authorization.error} onRetry={authorization.retry} /> : (
              <p role="status">{authorization.value === undefined ? "Consultando autorização…" : authorization.value
                ? "Autorização manual ativa." : "Sem autorização manual."}</p>
            )}
            {registration.error ? <AdminReadError error={registration.error} onRetry={registration.retry} /> : null}
            {registration.value === false ? <p>Somente salas registradas na CFactory do jogo podem receber autorização pelo painel.</p> : null}
            {issuer && registration.value === undefined && !registration.error ? <p role="status">Verificando registro da sala…</p> : null}
            {authorization.value || registration.value ? (
              <Button className="justify-self-start" variant={authorization.value ? "destructive" : "default"} type="button"
                disabled={!!action.pending} onClick={() => setReview({ kind: "authorization", room: selected, grant: !authorization.value })}>
                {authorization.value ? "Revogar autorização" : "Conceder autorização"}
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>
      <AdminTransactionStatus action={action} />
      {review?.kind === "factory" ? (
        <AdminConfirmation title="Vincular Factory confiável" target={ramTokenAddress} onCancel={() => setReview(undefined)} onConfirm={() => confirm(review)}>
          <p className="text-sm">Vincular <code className="wrap-anywhere">{factoryAddress}</code>. O vínculo é definitivo.</p>
        </AdminConfirmation>
      ) : null}
      {review?.kind === "authorization" ? (
        <AdminConfirmation title={review.grant ? "Conceder autorização manual" : "Revogar autorização manual"}
          target={ramTokenAddress} onCancel={() => setReview(undefined)} onConfirm={() => confirm(review)}>
          <p className="text-sm"><code className="wrap-anywhere">{review.room}</code></p>
          <p className="text-sm">{review.grant ? "O endereço poderá emitir RAM para terceiros."
            : "Se a sala estiver registrada na Factory confiável, ela continuará podendo emitir RAM para o dono."}</p>
        </AdminConfirmation>
      ) : null}
    </AdminPanel>
  );
}
