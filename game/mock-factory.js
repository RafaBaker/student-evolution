const STORAGE_KEY = "student_evolution_mock_factory_v1";
const SESSION_WALLET_KEY = "student_evolution_connected_wallet_v1";
const SESSION_ROOM_KEY = "student_evolution_selected_room_v1";

const DEFAULT_SIMULATED_WALLET = "0x71C95911E9a5D330f4D621842EC243EE1343292e";

const INITIAL_MOCK_ADDRESSES = [
  "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
  "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
  "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
];

function loadFactoryState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { roomsByOwner: {} };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.roomsByOwner !== "object" || !parsed.roomsByOwner) {
      return { roomsByOwner: {} };
    }
    return parsed;
  } catch {
    return { roomsByOwner: {} };
  }
}

function saveFactoryState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignora falhas de armazenamento em modo restrito
  }
}

function generateMockContractAddress(seedNumber) {
  const hexChars = "0123456789abcdef";
  let seed = (Date.now() ^ (seedNumber * 0x9e3779b9)) >>> 0;
  let address = "0x";

  for (let i = 0; i < 40; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    address += hexChars[(seed >>> 28) & 0x0f];
  }

  return address;
}

function ensureInitialRoomsForOwner(state, ownerAddress) {
  const key = ownerAddress.toLowerCase();
  if (!Array.isArray(state.roomsByOwner[key]) || state.roomsByOwner[key].length === 0) {
    state.roomsByOwner[key] = INITIAL_MOCK_ADDRESSES.map((contractAddress, index) => ({
      id: index + 1,
      name: `Sala #${index + 1}`,
      contractAddress,
      authorizedInRamToken: true,
      createdAt: "Instanciada via Factory (Simulação)",
    }));
    saveFactoryState(state);
  }
  return state.roomsByOwner[key];
}

export function shortenAddress(address) {
  if (!address || address.length < 12) {
    return address || "";
  }
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Simula a conexão da carteira na tela de login (sem chamar window.ethereum / MetaMask).
 * No futuro, será substituído pela solicitação de contas via MetaMask.
 */
export function connectSimulatedWallet() {
  const walletAddress = DEFAULT_SIMULATED_WALLET;
  const state = loadFactoryState();
  ensureInitialRoomsForOwner(state, walletAddress);

  try {
    window.sessionStorage.setItem(SESSION_WALLET_KEY, walletAddress);
  } catch {
    // Ignora caso sessionStorage esteja indisponível
  }

  return { address: walletAddress };
}

export function getConnectedWallet() {
  try {
    return window.sessionStorage.getItem(SESSION_WALLET_KEY);
  } catch {
    return null;
  }
}

export function disconnectSimulatedWallet() {
  try {
    window.sessionStorage.removeItem(SESSION_WALLET_KEY);
    window.sessionStorage.removeItem(SESSION_ROOM_KEY);
  } catch {
    // Ignora caso sessionStorage esteja indisponível
  }
}

/**
 * Simula a leitura do `mapping(address => address[])` no contrato Factory.
 */
export function getPlayerRooms(ownerAddress) {
  const targetOwner = ownerAddress || DEFAULT_SIMULATED_WALLET;
  const state = loadFactoryState();
  return [...ensureInitialRoomsForOwner(state, targetOwner)];
}

/**
 * Simula a chamada ao contrato Factory para instanciar uma nova sala para o jogador conectado.
 */
export function createSimulatedRoom(ownerAddress) {
  const targetOwner = ownerAddress || DEFAULT_SIMULATED_WALLET;
  const state = loadFactoryState();
  const rooms = ensureInitialRoomsForOwner(state, targetOwner);

  const nextId = rooms.length + 1;
  const newRoom = {
    id: nextId,
    name: `Sala #${nextId}`,
    contractAddress: generateMockContractAddress(nextId),
    authorizedInRamToken: true,
    createdAt: "Criada agora (Simulação)",
  };

  rooms.push(newRoom);
  saveFactoryState(state);
  return newRoom;
}

export function setSelectedRoom(contractAddress) {
  try {
    window.sessionStorage.setItem(SESSION_ROOM_KEY, contractAddress);
  } catch {
    // Ignora caso sessionStorage esteja indisponível
  }
}

export function resolveActiveRoom(searchString = window.location.search) {
  const params = new URLSearchParams(searchString);
  const roomFromUrl = params.get("room");

  const connectedWallet = getConnectedWallet();
  const rooms = getPlayerRooms(connectedWallet || DEFAULT_SIMULATED_WALLET);

  let storedRoomAddress = null;
  try {
    storedRoomAddress = window.sessionStorage.getItem(SESSION_ROOM_KEY);
  } catch {
    storedRoomAddress = null;
  }

  const targetAddress = roomFromUrl || storedRoomAddress;
  if (targetAddress) {
    const matched = rooms.find(
      (room) => room.contractAddress.toLowerCase() === targetAddress.toLowerCase()
    );
    if (matched) {
      return {
        room: matched,
        walletAddress: connectedWallet || DEFAULT_SIMULATED_WALLET,
        isDebugFallback: !connectedWallet,
      };
    }
  }

  return {
    room: rooms[0],
    walletAddress: connectedWallet || DEFAULT_SIMULATED_WALLET,
    isDebugFallback: !connectedWallet,
  };
}
