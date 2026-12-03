import {
  BaseError,
  createWalletClient,
  custom,
  getAddress,
  HttpRequestError,
  isAddress,
  isAddressEqual,
  MethodNotFoundRpcError,
  MethodNotSupportedRpcError,
  parseEventLogs,
  RpcRequestError,
  SwitchChainError,
  TimeoutError,
  UnsupportedProviderMethodError,
  type Address,
  type EIP1193Provider,
} from "viem";
import "viem/window";
import { factoryAbi, gameChain, getFactoryAddress, publicClient } from "./contract-client";

const WALLET_KEY = "student_evolution_connected_wallet_v1";
const ROOM_KEY = "student_evolution_selected_room_v1";

export interface Room {
  name: string;
  contractAddress: Address;
}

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

function readSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string | null) {
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // O navegador pode bloquear o armazenamento de sessão.
  }
}

export function shortenAddress(address: string): string {
  return address.length < 12 ? address : `${address.slice(0, 6)}...${address.slice(-4)}`;
}

const savedWallet = readSession(WALLET_KEY);
let walletSession: { address: Address | null; accounts: readonly Address[] } = {
  address: savedWallet && isAddress(savedWallet, { strict: false }) ? getAddress(savedWallet) : null,
  accounts: [],
};
const walletListeners = new Set<() => void>();

export function getWalletSession() {
  return walletSession;
}

export function subscribeWalletSession(listener: () => void) {
  walletListeners.add(listener);
  return () => { walletListeners.delete(listener); };
}

export function getConnectedWallet() {
  return walletSession.address;
}

function updateWalletSession(address: Address | null, accounts: readonly Address[]) {
  if (address !== walletSession.address) {
    writeSession(ROOM_KEY, null);
    writeSession(WALLET_KEY, address);
  } else if (accounts.length === walletSession.accounts.length
      && accounts.every((account, index) => account === walletSession.accounts[index])) {
    return;
  }
  walletSession = { address, accounts };
  walletListeners.forEach((listener) => listener());
}

export function switchWallet(address: Address) {
  if (!walletSession.accounts.includes(address)) {
    throw new Error("A conta selecionada não está mais conectada.");
  }
  updateWalletSession(address, walletSession.accounts);
}

export async function connect(addAccounts = false): Promise<{ address: Address }> {
  const provider = window.ethereum;
  if (!provider) throw new Error("Abra o jogo em um navegador com MetaMask.");

  const client = walletClient(provider);
  const previousAccounts = addAccounts ? await client.getAddresses() : [];
  if (addAccounts) {
    try {
      await client.requestPermissions({ eth_accounts: {} });
    } catch (error) {
      const unsupported = error instanceof BaseError && error.walk((cause) =>
        cause instanceof UnsupportedProviderMethodError || cause instanceof MethodNotFoundRpcError
        || cause instanceof MethodNotSupportedRpcError,
      );
      if (!unsupported) throw error;
      await client.requestAddresses();
    }
  } else if ((await client.requestAddresses()).length === 0) {
    throw new Error("A carteira não disponibilizou nenhuma conta.");
  }
  await ensureGameNetwork(client);

  const accounts = await client.getAddresses();
  const current = getConnectedWallet();
  if (provider !== window.ethereum || (addAccounts && !current)) {
    throw new Error("A sessão da carteira mudou. Conecte a carteira novamente.");
  }
  const added = addAccounts ? accounts.find((account) => !previousAccounts.includes(account)) : undefined;
  const address = added ?? accounts.find((account) => account === current) ?? accounts[0];
  if (!address) {
    throw new Error(`A carteira não disponibilizou nenhuma conta na rede ${gameChain.name}.`);
  }

  updateWalletSession(address, accounts);
  return { address };
}

export async function restoreConnectedWallet(): Promise<Address | null> {
  const restoring = walletSession;
  const saved = restoring.address;
  const provider = window.ethereum;
  if (!saved) return null;
  if (!provider) {
    disconnect();
    return null;
  }

  const client = walletClient(provider);
  const [accounts, chainId] = await Promise.all([
    client.getAddresses(),
    client.getChainId(),
  ]);

  if (getConnectedWallet() !== saved || provider !== window.ethereum) return null;
  const available = restoring === walletSession ? accounts : walletSession.accounts;
  if (!available.includes(saved) || chainId !== gameChain.id) {
    disconnect();
    return null;
  }

  updateWalletSession(saved, available);
  return saved;
}

export function watchWalletSession(onWalletChanged: (address: Address | null) => void) {
  const provider = window.ethereum;
  if (!provider) return;

  function invalidate() {
    if (!getConnectedWallet()) return;
    disconnect();
    onWalletChanged(null);
  }

  function handleAccountsChanged(accounts: string[]) {
    const saved = getConnectedWallet();
    if (!saved) return;
    const available = accounts.map((address) => getAddress(address));
    const address = available.includes(saved) ? saved : available[0] ?? null;
    updateWalletSession(address, available);
    if (address !== saved) onWalletChanged(address);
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
  updateWalletSession(null, []);
}

export function roomErrorMessage(cause: unknown, fallback: string) {
  if (!(cause instanceof BaseError)) return cause instanceof Error ? cause.message : fallback;

  const response = cause.walk((error) =>
    (error instanceof HttpRequestError || error instanceof RpcRequestError) && Boolean(error.status),
  );
  if (response instanceof HttpRequestError || response instanceof RpcRequestError) {
    return `${cause.shortMessage} (HTTP ${response.status})`;
  }

  const rpc = cause.walk((error) => error instanceof RpcRequestError);
  if (rpc instanceof RpcRequestError) return `${cause.shortMessage} (RPC ${rpc.code})`;

  if (cause.walk((error) => error instanceof HttpRequestError || error instanceof TimeoutError)) {
    return `${cause.shortMessage} (sem código HTTP disponível)`;
  }
  return cause.shortMessage;
}

export async function listRooms(walletAddress: Address): Promise<Room[]> {
  return readRooms(await getFactoryAddress(), walletAddress);
}

async function readRooms(factory: Address, walletAddress: Address): Promise<Room[]> {
  const addresses = await publicClient.readContract({
    address: factory,
    abi: factoryAbi,
    functionName: "getClassrooms",
    args: [walletAddress],
  });
  return addresses.map((contractAddress, index) => ({
    name: `Sala #${index + 1}`,
    contractAddress,
  }));
}

export function selectRoom(contractAddress: Address) {
  writeSession(ROOM_KEY, contractAddress);
}

export async function createRoom(account: Address, signal: AbortSignal): Promise<Address> {
  const factory = await getFactoryAddress();
  const { request } = await publicClient.simulateContract({
    address: factory,
    abi: factoryAbi,
    functionName: "createClassroom",
    account,
  });
  const wallet = await getRoomWallet(account, signal);
  signal.throwIfAborted();
  const hash = await wallet.writeContract(request);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("A transação de criação da sala foi revertida.");

  const creation = parseEventLogs({
    abi: factoryAbi,
    eventName: "ClassroomCreated",
    logs: receipt.logs,
  }).find((log) => isAddressEqual(log.address, factory) && isAddressEqual(log.args.player, account));
  if (!creation) throw new Error("A transação foi confirmada, mas o evento ClassroomCreated está ausente.");

  return creation.args.classroom;
}

export async function resolveActiveRoom(search: string) {
  const walletAddress = await restoreConnectedWallet();
  if (!walletAddress) throw new Error("Conecte a carteira para abrir a sala.");
  const roomFromUrl = new URLSearchParams(search).get("room");
  const target = roomFromUrl ?? readSession(ROOM_KEY);
  const factory = await getFactoryAddress();
  const rooms = await readRooms(factory, walletAddress);
  const selected = rooms.find(
    ({ contractAddress }) => contractAddress.toLowerCase() === target?.toLowerCase(),
  );
  if (roomFromUrl !== null && !selected) throw new Error("A sala do link não pertence à carteira conectada.");

  const room = selected ?? rooms[0];
  if (!room) throw new Error("Crie uma sala em Minhas Salas para entrar na arena.");
  return { room, walletAddress, factory };
}

export async function getRoomWallet(walletAddress: Address, signal: AbortSignal, sessionError?: string) {
  signal.throwIfAborted();
  const provider = window.ethereum;
  const account = await restoreConnectedWallet();
  signal.throwIfAborted();
  if (!provider || provider !== window.ethereum || !account || !isAddressEqual(account, walletAddress)
      || getConnectedWallet()?.toLowerCase() !== walletAddress.toLowerCase()) {
    throw new Error(sessionError ?? "A conta ou rede mudou. Reconecte a carteira para operar a sala.");
  }
  return walletClient(provider);
}
