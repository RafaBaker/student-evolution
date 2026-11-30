import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Address } from "viem";
import type { Room } from "./room-service";
import {
  createRoom,
  disconnect,
  listRooms,
  restoreConnectedWallet,
  roomErrorMessage,
  selectRoom,
  shortenAddress,
} from "./room-service";
import "./styles/rooms.css";

export function RoomsPage() {
  const navigate = useNavigate();
  const [wallet, setWallet] = useState<Address>();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState("Carregando salas…");

  useEffect(() => {
    let active = true;

    async function loadRooms() {
      const address = await restoreConnectedWallet();
      if (!address) {
        if (active) navigate("/", { replace: true });
        return;
      }

      const availableRooms = await listRooms(address);
      if (!active) return;
      setWallet(address);
      setRooms(availableRooms);
      setStatus(availableRooms.length ? "" : "Você ainda não tem salas. Crie a primeira para entrar.");
    }

    void loadRooms().catch((error: unknown) => {
      if (active) setStatus(roomErrorMessage(error, "Não foi possível carregar as salas."));
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  async function addRoom() {
    if (!wallet || creating) return;
    setCreating(true);
    setStatus("Confirme a criação na carteira e aguarde a transação.");
    let createdAddress: Address | undefined;
    try {
      createdAddress = await createRoom(wallet);
      selectRoom(createdAddress);
      setRooms(await listRooms(wallet));
      setStatus(`Sala ${shortenAddress(createdAddress)} criada.`);
    } catch (error) {
      setStatus(createdAddress
        ? `Sala ${shortenAddress(createdAddress)} criada. Recarregue a página para atualizar a lista.`
        : roomErrorMessage(error, "Não foi possível criar a sala."));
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
            <p className="topbar-subtitle">Salas registradas para a sua carteira</p>
          </div>
          <div className="wallet-actions">
            <span id="connected-wallet-pill" className="wallet-pill" title={wallet}>
              {wallet ? shortenAddress(wallet) : "Conectando…"}
            </span>
            <button id="disconnect-btn" className="disconnect-btn" type="button" onClick={leave}>
              Desconectar
            </button>
          </div>
        </header>
        <section className="factory-bar" aria-label="Ações da Factory">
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
            {creating ? "Criando sala…" : "+ Criar sala"}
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
              </div>
              <div className="room-meta">
                <span className="room-address-label">Contrato da sala</span>
                <span className="room-address" title={room.contractAddress}>{shortenAddress(room.contractAddress)}</span>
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
