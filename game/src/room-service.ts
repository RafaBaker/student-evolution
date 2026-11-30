import { createWalletClient, custom, SwitchChainError, type EIP1193Provider } from "viem";
import { hardhat, sepolia } from "viem/chains";
import "viem/window";

const FACTORY_KEY = "student_evolution_mock_factory_v1";
const WALLET_KEY = "student_evolution_connected_wallet_v1";
const ROOM_KEY = "student_evolution_selected_room_v1";

const DEFAULT_WALLET = "0x71C95911E9a5D330f4D621842EC243EE1343292e";
const INITIAL_ADDRESSES = [
  "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
  "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
  "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
];

export interface Room {
  id: number;
  name: string;
  contractAddress: string;
  authorizedInRamToken: boolean;
  createdAt: string;
}

interface FactoryState {
  roomsByOwner: Record<string, Room[]>;
}

const network = import.meta.env.VITE_NETWORK ?? "hardhat";

if (network !== "hardhat" && network !== "sepolia") {
  throw new Error(`Rede inválida: ${network}`);
}

const gameChain = network === "sepolia" ? sepolia : hardhat;

function walletClient(provider: EIP1193Provider) {
  return createWalletClient({
    chain: gameChain,
    transport: custom(provider),
  });
}

async function ensureGameNetwork(client: ReturnType<typeof walletClient>) {
  if ((await client.getChainId()) === gameChain.id) return;

  try {
    await client.switchChain({ id: gameChain.id });
  } catch (error) {
    if (!(error instanceof SwitchChainError)) throw error;
    await client.addChain({ chain: gameChain });
    await client.switchChain({ id: gameChain.id });
  }

  if ((await client.getChainId()) !== gameChain.id) {
    throw new Error(`Selecione a rede ${gameChain.name} (${gameChain.id}) na carteira.`);
  }
}

type StorageName = "localStorage" | "sessionStorage";

function readStorage(storage: StorageName, key: string): string | null {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: StorageName, key: string, value: string | null) {
  try {
    if (value === null) {
      window[storage].removeItem(key);
    } else {
      window[storage].setItem(key, value);
    }
  } catch {
    // A demo também pode ser aberta com o armazenamento do navegador bloqueado.
  }
}

function loadFactoryState(): FactoryState {
  const saved = readStorage("localStorage", FACTORY_KEY);
  if (saved) {
    try {
      const state = JSON.parse(saved) as FactoryState | null;
      if (state?.roomsByOwner && typeof state.roomsByOwner === "object" && !Array.isArray(state.roomsByOwner)) {
        return state;
      }
    } catch {
      // Recria as salas iniciais se o armazenamento estiver corrompido.
    }
  }
  return { roomsByOwner: {} };
}

function saveFactoryState(state: FactoryState) {
  writeStorage("localStorage", FACTORY_KEY, JSON.stringify(state));
}

function ensureRooms(state: FactoryState, walletAddress: string): Room[] {
  const owner = walletAddress.toLowerCase();
  const existing = state.roomsByOwner[owner];
  if (Array.isArray(existing) && existing.length > 0) {
    return existing;
  }

  const rooms = INITIAL_ADDRESSES.map((contractAddress, index) => ({
    id: index + 1,
    name: `Sala #${index + 1}`,
    contractAddress,
    authorizedInRamToken: true,
    createdAt: "Instanciada via Factory (Simulação)",
  }));
  state.roomsByOwner[owner] = rooms;
  saveFactoryState(state);
  return rooms;
}

export function shortenAddress(address: string): string {
  return address.length < 12 ? address : `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function getConnectedWallet(): string | null {
  return readStorage("sessionStorage", WALLET_KEY);
}

export async function connect(): Promise<{ address: string }> {
  const provider = window.ethereum;
  if (!provider) throw new Error("Abra o jogo em um navegador com MetaMask.");

  const client = walletClient(provider);
  const accounts = await client.requestAddresses();
  if (accounts.length === 0) {
    throw new Error("A carteira não disponibilizou nenhuma conta.");
  }
  await ensureGameNetwork(client);

  const [address] = await client.getAddresses();
  if (!address) {
    throw new Error(`A carteira não disponibilizou nenhuma conta na rede ${gameChain.name}.`);
  }

  if (getConnectedWallet()?.toLowerCase() !== address.toLowerCase()) {
    writeStorage("sessionStorage", ROOM_KEY, null);
  }
  writeStorage("sessionStorage", WALLET_KEY, address);
  return { address };
}

export async function restoreConnectedWallet(): Promise<string | null> {
  const saved = getConnectedWallet();
  const provider = window.ethereum;
  if (!saved || !provider) return null;

  const client = walletClient(provider);
  const [[address], chainId] = await Promise.all([
    client.getAddresses(),
    client.getChainId(),
  ]);

  if (address?.toLowerCase() !== saved.toLowerCase() || chainId !== gameChain.id) {
    disconnect();
    return null;
  }

  return address;
}

export function watchWalletSession(onInvalidated: () => void) {
  const provider = window.ethereum;
  if (!provider) return;

  function invalidate() {
    if (!getConnectedWallet()) return;
    disconnect();
    onInvalidated();
  }

  function handleAccountsChanged(accounts: string[]) {
    const saved = getConnectedWallet();
    if (saved && accounts[0]?.toLowerCase() !== saved.toLowerCase()) {
      invalidate();
    }
  }

  function handleChainChanged(chainId: string) {
    if (Number(chainId) !== gameChain.id) invalidate();
  }

  provider.on("accountsChanged", handleAccountsChanged);
  provider.on("chainChanged", handleChainChanged);
  provider.on("disconnect", invalidate);

  return () => {
    provider.removeListener("accountsChanged", handleAccountsChanged);
    provider.removeListener("chainChanged", handleChainChanged);
    provider.removeListener("disconnect", invalidate);
  };
}

export function disconnect() {
  writeStorage("sessionStorage", WALLET_KEY, null);
  writeStorage("sessionStorage", ROOM_KEY, null);
}

export async function listRooms(walletAddress: string): Promise<Room[]> {
  return [...ensureRooms(loadFactoryState(), walletAddress)];
}

export function selectRoom(contractAddress: string) {
  writeStorage("sessionStorage", ROOM_KEY, contractAddress);
}

export async function createRoom(walletAddress: string): Promise<Room> {
  const state = loadFactoryState();
  const rooms = ensureRooms(state, walletAddress);
  const id = Math.max(...rooms.map((room) => room.id)) + 1;
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const contractAddress = `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  const room = {
    id,
    name: `Sala #${id}`,
    contractAddress,
    authorizedInRamToken: true,
    createdAt: "Criada agora (Simulação)",
  };
  rooms.push(room);
  saveFactoryState(state);
  selectRoom(contractAddress);
  return room;
}

export async function resolveActiveRoom(search: string): Promise<{ room: Room; walletAddress: string }> {
  const walletAddress = await restoreConnectedWallet();
  if (!walletAddress) throw new Error("Conecte a carteira para abrir a sala.");
  const roomFromUrl = new URLSearchParams(search).get("room");
  const target = roomFromUrl ?? readStorage("sessionStorage", ROOM_KEY);
  const rooms = await listRooms(walletAddress);
  const room = rooms.find(
    ({ contractAddress }) => contractAddress.toLowerCase() === target?.toLowerCase(),
  ) ?? rooms[0];
  return { room, walletAddress };
}
