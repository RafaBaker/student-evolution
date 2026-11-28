import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import exchangeIcon from "../../exchange-svgrepo-com.svg";
import { resolveActiveRoom, shortenAddress } from "../room-service";
import { ArenaCanvas } from "./ArenaCanvas";
import type { ArenaCounts, ArenaEvents } from "./ArenaCanvas";
import { createArenaEconomy, formatEth, STUDENT_COST } from "./economy";
import { SwapDialog } from "./SwapDialog";
import "../styles/arena.css";

type ActiveRoom = Awaited<ReturnType<typeof resolveActiveRoom>>;

function formatCountdown(seconds: number | null): string {
  if (seconds === null) return "--:--";
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  return `${minutes}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function ArenaMatch() {
  const [economy] = useState(createArenaEconomy);
  const [balance, setBalance] = useState(economy.getBalance);
  const [counts, setCounts] = useState<ArenaCounts>({ student: 0, intern: 0, senior: 0, tokens: 0 });
  const [countdown, setCountdown] = useState<number | null>(null);
  const [spawnStudent, setSpawnStudent] = useState<(() => void) | null>(null);
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);

  const events = useMemo<ArenaEvents>(() => ({
    onCounts: setCounts,
    onCountdown: setCountdown,
    onCollect: (amount) => setBalance(economy.collect(amount)),
    onEvolution: setStatus,
    onReady: (spawn) => setSpawnStudent(() => spawn),
  }), [economy]);

  const handleLoadError = useCallback((error: unknown) => {
    console.error(error);
    setLoadError(true);
  }, []);

  function buy() {
    if (!spawnStudent) return;
    try {
      const updated = economy.buyStudent(spawnStudent);
      if (updated) {
        setBalance(updated);
        setStatus(`Estudante comprado por ${STUDENT_COST} RAM!`);
      }
    } catch {
      setStatus("Não foi possível criar o estudante.");
    }
  }

  function swap(amount: string) {
    const result = economy.swap(amount);
    if (result) {
      setBalance(result.balance);
      setStatus(`Troca realizada · −${result.amount} RAM / +${formatEth(result.milliEth)}`);
    }
    return result;
  }

  return (
    <main className="main-layout">
      <div className="game-column">
        <section className="hud" aria-label="Status da carteira fictícia e emissão de tokens">
          <div className="wallet-group">
            <div className="hud-card">
              <span className="hud-label">Carteira do Jogo (Fictícia)</span>
              <div className="wallet-balances">
                <span id="wallet-balance" className="hud-value hud-value--wallet">{balance.ram} RAM</span>
                <span id="wallet-eth-balance" className="hud-value--eth">{formatEth(balance.milliEth)}</span>
              </div>
            </div>
            <button
              className="swap-trigger-btn"
              type="button"
              data-tooltip="Trocar RAM por ETH"
              aria-label="Trocar RAM por ETH"
              aria-haspopup="dialog"
              onClick={() => setSwapOpen(true)}
            >
              <img src={exchangeIcon} alt="" className="swap-btn-icon" />
            </button>
          </div>
          <div className="hud-card">
            <span className="hud-label">Próximo Token</span>
            <span id="token-countdown" className="hud-value">{formatCountdown(countdown)}</span>
          </div>
          <div className="hud-card">
            <span className="hud-label">Na Arena</span>
            <span id="arena-tokens" className="hud-value">{counts.tokens}</span>
          </div>
        </section>
        <ArenaCanvas events={events} onError={handleLoadError} />
        {loadError ? <p role="alert">Não foi possível iniciar o jogo.</p> : null}
        {!spawnStudent && !loadError ? <p role="status">Carregando o jogo…</p> : null}
        <p className="controls">
          Arraste dois personagens do mesmo nível para evoluí-los. Clique nos tokens
          quadrados para coletar RAM.
        </p>
      </div>
      <aside className="shop" aria-label="Loja do jogo">
        <h2 className="shop-title">Loja</h2>
        <div className="shop-item">
          <div className="shop-item-header">
            <span className="shop-item-name">Estudante</span>
            <span className="shop-price">{STUDENT_COST} RAM</span>
          </div>
          <button
            className="shop-btn"
            type="button"
            disabled={!spawnStudent || balance.ram < STUDENT_COST}
            onClick={buy}
          >
            Comprar Estudante ({STUDENT_COST} RAM)
          </button>
        </div>
        <p className="shop-status" aria-live="polite">{status}</p>
        <div className="roster">
          <span className="roster-title">Personagens na Arena</span>
          <div className="roster-row">
            <span>Estudantes (2 min)</span>
            <span id="student-count" className="roster-count">{counts.student}</span>
          </div>
          <div className="roster-row">
            <span>Estagiários (1 min)</span>
            <span id="intern-count" className="roster-count">{counts.intern}</span>
          </div>
          <div className="roster-row">
            <span>Sêniores (30 s)</span>
            <span id="senior-count" className="roster-count">{counts.senior}</span>
          </div>
        </div>
      </aside>
      <SwapDialog open={swapOpen} balance={balance} onDismiss={() => setSwapOpen(false)} onSwap={swap} />
    </main>
  );
}

function ArenaRoom({ search }: { search: string }) {
  const [activeRoom, setActiveRoom] = useState<ActiveRoom>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void resolveActiveRoom(search).then((selection) => {
      if (active) setActiveRoom(selection);
    }).catch(() => {
      if (active) setError(true);
    });
    return () => {
      active = false;
    };
  }, [search]);

  return (
    <div className="arena-page">
      <header className="arena-header">
        <Link to="/salas" className="back-rooms-link">← Voltar para Salas</Link>
        <h1>Student Evolution</h1>
        {activeRoom ? (
          <div className="session-badges">
            <span className="session-pill">
              Sala: <strong id="active-room-badge" title={activeRoom.room.contractAddress}>
                {activeRoom.room.name} ({shortenAddress(activeRoom.room.contractAddress)})
              </strong>
            </span>
            <span className="session-pill">
              Conta: <strong title={activeRoom.walletAddress}>{shortenAddress(activeRoom.walletAddress)}</strong>
            </span>
          </div>
        ) : null}
      </header>
      {activeRoom ? <ArenaMatch /> : (
        <p className="route-status" role={error ? "alert" : "status"}>
          {error ? "Não foi possível abrir a sala." : "Carregando sala…"}
        </p>
      )}
    </div>
  );
}

export default function ArenaPage() {
  const { search } = useLocation();
  return <ArenaRoom key={search} search={search} />;
}
