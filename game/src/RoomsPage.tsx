import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Address } from "viem";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAdminAccess } from "./admin/useAdminAccess";
import { WalletSwitcher } from "./components/WalletSwitcher";
import type { Room } from "./room-service";
import {
  createRoom,
  disconnect,
  getConnectedWallet,
  listRooms,
  restoreConnectedWallet,
  roomErrorMessage,
  selectRoom,
  shortenAddress,
} from "./room-service";
import "./styles/rooms.css";

export function RoomsPage() {
  const navigate = useNavigate();
  const { permissions } = useAdminAccess();
  const [wallet, setWallet] = useState<Address>();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState("Carregando salas…");
  const lifetime = useRef<AbortController>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    const { signal } = controller;

    async function loadRooms() {
      const address = await restoreConnectedWallet();
      if (signal.aborted) return;
      if (!address) {
        if (!getConnectedWallet()) navigate("/", { replace: true });
        return;
      }

      const availableRooms = await listRooms(address);
      if (signal.aborted) return;
      setWallet(address);
      setRooms(availableRooms);
      setStatus(availableRooms.length ? "" : "Você ainda não tem salas. Crie a primeira para entrar.");
    }

    void loadRooms().catch((error: unknown) => {
      if (!signal.aborted) setStatus(roomErrorMessage(error, "Não foi possível carregar as salas."));
    });
    return () => controller.abort();
  }, [navigate]);

  async function addRoom() {
    const signal = lifetime.current?.signal;
    if (!wallet || creating || !signal || signal.aborted) return;
    setCreating(true);
    setStatus("Confirme a criação na carteira e aguarde a transação.");
    let createdAddress: Address | undefined;
    try {
      createdAddress = await createRoom(wallet, signal);
      if (signal.aborted || getConnectedWallet() !== wallet) return;
      selectRoom(createdAddress);
      const availableRooms = await listRooms(wallet);
      if (signal.aborted) return;
      setRooms(availableRooms);
      setStatus(`Sala ${shortenAddress(createdAddress)} criada.`);
    } catch (error) {
      if (!signal.aborted) {
        setStatus(createdAddress
          ? `Sala ${shortenAddress(createdAddress)} criada. Recarregue a página para atualizar a lista.`
          : roomErrorMessage(error, "Não foi possível criar a sala."));
      }
    } finally {
      if (!signal.aborted) setCreating(false);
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
            {permissions?.token || permissions?.exchange ? (
              <Link className={buttonVariants({ variant: "outline", size: "sm" })} to="/admin">Admin</Link>
            ) : null}
            <WalletSwitcher />
            <Button id="disconnect-btn" variant="outline" size="sm" type="button" onClick={leave}>
              Desconectar
            </Button>
          </div>
        </header>
        <section className="factory-bar" aria-label="Ações da Factory">
          <p className="factory-info">
            Total de salas encontradas: <strong id="rooms-count">{rooms.length}</strong>.
          </p>
          <Button
            id="create-room-btn"
            type="button"
            disabled={!wallet || creating}
            onClick={addRoom}
          >
            {creating ? "Criando sala…" : "+ Criar sala"}
          </Button>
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
