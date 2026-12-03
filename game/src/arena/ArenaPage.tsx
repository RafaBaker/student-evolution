import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { InputGroupCopyButton } from "@/components/ui/input-grou-copy-button";
import { WalletSwitcher } from "../components/WalletSwitcher";
import { ArenaCanvas } from "./ArenaCanvas";
import { SwapDialog } from "./SwapDialog";
import type { SwapFeedback } from "./SwapDialog";
import {
  PURCHASABLE_STUDENT_LEVEL,
  arenaActionError,
  buyRoomStudent,
  claimRoomRewards,
  mergeRoomStudents,
  swapRoomRam,
  usesPendingClaims,
} from "./arena-service";
import type { ArenaRoom, ArenaSnapshot, TransactionScope } from "./arena-service";
import { formatAmount, levelName } from "./economy";
import { useArenaState } from "./useArenaState";
import "../styles/arena.css";

type Action = "buy" | "claim" | "merge" | "swap";
const WAITING_FOR_BLOCK = "Aguardando o próximo bloco";
const rosterLabels = ["Estudantes", "Estagiários", "Sêniores"];
const rosterIds = ["student-count", "intern-count", "senior-count"];

interface ArenaMatchProps {
  room: ArenaRoom;
  snapshot: ArenaSnapshot;
  estimate: bigint;
  production?: { amount: bigint };
  error: string;
  refresh: TransactionScope["onReceipt"];
}

function ArenaMatch({ room, snapshot, estimate, production, error, refresh }: ArenaMatchProps) {
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<Action>();
  const [feedback, setFeedback] = useState<{ action: Action } & SwapFeedback>();
  const [swapOpen, setSwapOpen] = useState(false);
  const [receiptBlock, setReceiptBlock] = useState(0n);
  const [lastPurchase, setLastPurchase] = useState<{ level: number; blockNumber: bigint }>();
  const lifetime = useRef<AbortController>(undefined);
  const running = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  const { decimals, lastLevel, studentPrice } = room;
  const updating = snapshot.blockNumber < receiptBlock;
  const unavailable = Boolean(error) || updating;
  const canClaim = snapshot.pending > 0n || (usesPendingClaims && estimate > 0n);
  const canBuyStudent = studentPrice > 0n && snapshot.balance >= studentPrice;
  const waitingForBlock = !usesPendingClaims && snapshot.pending === 0n && estimate > 0n && !error;

  async function run<T>(
    action: Action,
    work: (scope: TransactionScope) => Promise<T>,
    outcome: (result: T) => SwapFeedback,
  ): Promise<T | undefined> {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || running.current || unavailable) return undefined;
    running.current = true;
    setBusy(action);
    setFeedback({ action, text: "Consultando a rede…" });

    try {
      const result = await work({
        signal,
        onStatus(text) {
          if (!signal.aborted) setFeedback({ action, text });
        },
        onReceipt(blockNumber, resetProduction) {
          if (signal.aborted) return;
          setReceiptBlock(blockNumber);
          refresh(blockNumber, resetProduction);
        },
      });
      if (signal.aborted) return undefined;
      setFeedback({ action, ...outcome(result) });
      return result;
    } catch (cause) {
      if (!signal.aborted) setFeedback({ action, kind: "error", text: arenaActionError(cause) });
      return undefined;
    } finally {
      running.current = false;
      if (!signal.aborted) setBusy(undefined);
    }
  }

  function claim() {
    void run("claim", (scope) => claimRoomRewards(room, scope), (amount) => amount === undefined
      ? { text: WAITING_FOR_BLOCK }
      : { kind: "success", text: `${formatAmount(amount, decimals)} RAM creditados na carteira.` });
  }

  function buy() {
    void run("buy", (scope) => buyRoomStudent(room, PURCHASABLE_STUDENT_LEVEL, scope), ({ level, price, blockNumber }) => {
      setLastPurchase({ level, blockNumber });
      return {
        kind: "success",
        text: `Compra confirmada! ${levelName(level)} adicionado à sala (-${formatAmount(price, decimals)} RAM).`,
      };
    });
  }

  const inlineFeedback = swapOpen && feedback?.action === "swap" ? undefined : feedback;

  return (
    <main className="main-layout">
      <div className="game-column">
        <section className="hud" aria-label="Produção de RAM da sala">
          <div className="hud-card">
            <span className="hud-label">RAM produzido (estimativa)</span>
            <span id="pending-rewards" className="hud-value">{formatAmount(estimate, decimals)} RAM</span>
          </div>
          <div className="hud-card">
            <span className="hud-label">RAM por segundo</span>
            <span className="hud-value">{formatAmount(snapshot.rate, decimals + 2)} RAM/s</span>
          </div>
          <div className="hud-card">
            <span className="hud-label">Multiplicador da sala</span>
            <span className="hud-value">{formatAmount(snapshot.multiplier, 2)}×</span>
          </div>
          <div className="hud-card">
            <span className="hud-label">Carteira</span>
            <div className="wallet-balances">
              <span className="hud-value hud-value--wallet">{formatAmount(snapshot.balance, decimals)} RAM</span>
              <span className="hud-value--eth">{formatAmount(snapshot.ethBalance, 18)} ETH</span>
            </div>
          </div>
        </section>
        <ArenaCanvas
          roster={snapshot.roster}
          blockNumber={snapshot.blockNumber}
          lastLevel={lastLevel}
          production={production}
          purchase={lastPurchase}
          canMerge={!busy && !unavailable && !swapOpen}
          onMerge={(level) => run("merge", (scope) => mergeRoomStudents(room, level, scope), ({ level: evolved }) => ({
            kind: "success", text: `Fusão confirmada. Evolução para ${levelName(evolved)}.`,
          }))}
          onError={(cause) => {
            console.error(cause);
            setLoadError(true);
          }}
        />
        {loadError ? <p role="alert">Não foi possível iniciar a arena.</p> : (
          <p className="controls">Arraste um personagem sobre outro do mesmo nível para fundir a dupla.</p>
        )}
      </div>
      <aside className="shop" aria-label="Personagens e operações da sala">
        <h2 className="shop-title">Loja</h2>
        <div className="shop-item">
          <div className="shop-item-header">
            <span className="shop-item-name">{levelName(PURCHASABLE_STUDENT_LEVEL)}</span>
            <span className="shop-price">{formatAmount(studentPrice, decimals)} RAM</span>
          </div>
          <Button
            type="button"
            className="h-auto min-h-9 w-full py-2 whitespace-normal"
            onClick={buy}
            disabled={Boolean(busy) || unavailable || !canBuyStudent}
          >
            Comprar {levelName(PURCHASABLE_STUDENT_LEVEL)} ({formatAmount(studentPrice, decimals)} RAM)
          </Button>
        </div>
        {/* TODO: implementar o fluxo de pagamento da melhoria da sala.
        <Button
          type="button"
          className="h-auto min-h-9 w-full py-2 whitespace-normal"
          onClick={upgrade}
          disabled={Boolean(busy) || unavailable || roomUpgraded || needsUpgradeFunds}
        >
          {roomUpgraded ? "Sala já melhorada" : `Melhorar sala (${formatAmount(upgradePrice, decimals)} RAM)`}
        </Button>
        */}
        <div className="roster">
          <span className="roster-title">Personagens na arena</span>
          {snapshot.roster.map((count, index) => (
            <div className="roster-row" key={index}>
              <span>{rosterLabels[index] ?? levelName(index + 1)}</span>
              <span className="roster-count" id={rosterIds[index]}>{count.toString()}</span>
            </div>
          ))}
        </div>
        <Button type="button" className="w-full" onClick={claim} disabled={Boolean(busy) || unavailable || !canClaim}>
          Coletar RAM
        </Button>
        {waitingForBlock && inlineFeedback?.text !== WAITING_FOR_BLOCK ? (
          <p className="shop-status" role="status">{WAITING_FOR_BLOCK}</p>
        ) : null}
        <Button type="button" variant="outline" className="w-full" disabled={Boolean(busy) || unavailable} onClick={() => {
          setFeedback(undefined);
          setSwapOpen(true);
        }}>
          Trocar RAM por ETH
        </Button>
        {inlineFeedback ? (
          <p className={`shop-status swap-feedback--${inlineFeedback.kind ?? "pending"}`} role="status">
            {inlineFeedback.text}
          </p>
        ) : null}
      </aside>
      {swapOpen ? (
        <SwapDialog
          decimals={decimals}
          balance={snapshot.balance}
          ethBalance={snapshot.ethBalance}
          quote={"quote" in snapshot.exchange ? snapshot.exchange.quote : undefined}
          error={error || ("error" in snapshot.exchange ? snapshot.exchange.error : "")}
          busy={busy === "swap"}
          updating={updating}
          feedback={feedback?.action === "swap" ? feedback : undefined}
          onEdit={() => setFeedback(undefined)}
          onDismiss={() => setSwapOpen(false)}
          onSwap={(amount) => run("swap", (scope) => swapRoomRam(room, amount, scope), ({ ramAmount, ethAmount }) => ({
            kind: "success",
            text: `Troca confirmada! ${formatAmount(ramAmount, decimals)} RAM convertidos em ${formatAmount(ethAmount, 18)} ETH.`,
          }))}
        />
      ) : null}
    </main>
  );
}

function ArenaRoomView({ search }: { search: string }) {
  const { room, snapshot, estimate, production, error, refresh } = useArenaState(search);

  return (
    <div className="arena-page">
      <header className="arena-header">
        <Link to="/salas" className="back-rooms-link">← Voltar para Salas</Link>
        <h1>Student Evolution</h1>
        <div className="session-badges">
          {room ? (
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <span className="session-pill"><strong>{room.room.name}</strong></span>
              <div className="w-56 max-w-full">
                <InputGroupCopyButton label="Endereço da sala" value={room.room.contractAddress} />
              </div>
            </div>
          ) : null}
          <WalletSwitcher />
        </div>
      </header>
      {room && snapshot ? (
        <ArenaMatch {...{ room, snapshot, estimate, production, error, refresh }} />
      ) : null}
      {error ? (
        <p className="route-status" role="alert">{snapshot ? `Estimativa pausada. ${error}` : error}</p>
      ) : !snapshot ? (
        <p className="route-status" role="status">Carregando sala…</p>
      ) : null}
    </div>
  );
}

export default function ArenaPage() {
  const { search } = useLocation();
  return <ArenaRoomView key={search} search={search} />;
}
