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
  ensureRooms(loadFactoryState(), DEFAULT_WALLET);
  writeStorage("sessionStorage", WALLET_KEY, DEFAULT_WALLET);
  return { address: DEFAULT_WALLET };
}

export function disconnect() {
  writeStorage("sessionStorage", WALLET_KEY, null);
  writeStorage("sessionStorage", ROOM_KEY, null);
}

export async function listRooms(walletAddress = DEFAULT_WALLET): Promise<Room[]> {
  return [...ensureRooms(loadFactoryState(), walletAddress)];
}

export function selectRoom(contractAddress: string) {
  writeStorage("sessionStorage", ROOM_KEY, contractAddress);
}

export async function createRoom(walletAddress = DEFAULT_WALLET): Promise<Room> {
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
  const walletAddress = getConnectedWallet() || DEFAULT_WALLET;
  const roomFromUrl = new URLSearchParams(search).get("room");
  const target = roomFromUrl ?? readStorage("sessionStorage", ROOM_KEY);
  const rooms = await listRooms(walletAddress);
  const room = rooms.find(
    ({ contractAddress }) => contractAddress.toLowerCase() === target?.toLowerCase(),
  ) ?? rooms[0];
  return { room, walletAddress };
}
