import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  connect,
  createRoom,
  disconnect,
  getConnectedWallet,
  listRooms,
  selectRoom,
  shortenAddress,
} from "./room-service";
import type { Room } from "./room-service";
import "./styles/rooms.css";

export function RoomsPage() {
  const navigate = useNavigate();
  const [wallet, setWallet] = useState("");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState("Carregando salas…");

  useEffect(() => {
    let active = true;

    async function loadRooms() {
      const address = getConnectedWallet() || (await connect()).address;
      const availableRooms = await listRooms(address);
      if (active) {
        setWallet(address);
        setRooms(availableRooms);
        setStatus("");
      }
    }

    void loadRooms().catch(() => {
      if (active) setStatus("Não foi possível carregar as salas.");
    });
    return () => {
      active = false;
    };
  }, []);

  async function addRoom() {
    setCreating(true);
    try {
      const room = await createRoom(wallet);
      setRooms((current) => [...current, room]);
      setStatus(`${room.name} (${shortenAddress(room.contractAddress)}) instanciada no Factory simulado!`);
    } catch {
      setStatus("Não foi possível criar a sala.");
    } finally {
      setCreating(false);
    }
  }

  function leave() {
    disconnect();
    navigate("/");
  }

  return (
    <div className="rooms-page">
      <main className="rooms-container">
        <header className="topbar">
          <div>
            <h1>Minhas Salas</h1>
            <p className="topbar-subtitle">Salas associadas à sua carteira simulada</p>
          </div>
          <div className="wallet-actions">
            <span id="connected-wallet-pill" className="wallet-pill" title={wallet}>
              {shortenAddress(wallet) || "Conectando…"}
            </span>
            <button id="disconnect-btn" className="disconnect-btn" type="button" onClick={leave}>
              Desconectar
            </button>
          </div>
        </header>
        <section className="factory-bar" aria-label="Ações do Factory simulado">
          <p className="factory-info">
            Total de salas encontradas: <strong id="rooms-count">{rooms.length}</strong>.
          </p>
          <button
            id="create-room-btn"
            className="create-room-btn"
            type="button"
            disabled={!wallet || creating}
            onClick={addRoom}
          >
            + Instanciar Nova Sala (Simular Factory)
          </button>
        </section>
        <p id="rooms-status" className="rooms-status" aria-live="polite">{status}</p>
        <section id="rooms-grid" className="rooms-grid" aria-label="Lista de salas do jogador">
          {rooms.map((room) => (
            <Link
              key={room.contractAddress}
              to={`/arena?room=${encodeURIComponent(room.contractAddress)}`}
              onClick={() => selectRoom(room.contractAddress)}
              className="room-card"
              aria-label={`Entrar na ${room.name}`}
            >
              <div className="room-card-header">
                <span className="room-name">{room.name}</span>
                <span className="room-badge">{room.authorizedInRamToken ? "Ativa" : "Inativa"}</span>
              </div>
              <div className="room-meta">
                <span className="room-address-label">Contrato da Sala (Simulado)</span>
                <span className="room-address" title={room.contractAddress}>{shortenAddress(room.contractAddress)}</span>
                <span className="room-created">{room.createdAt}</span>
              </div>
              <span className="room-enter-cta">
                Entrar na Sala <span aria-hidden="true">→</span>
              </span>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
