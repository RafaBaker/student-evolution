import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
  isAddressEqual,
  parseEventLogs,
} from "viem";
import type { Address, Hash } from "viem";
import { hardhat } from "viem/chains";
import {
  classroomAbi,
  exchangeAbi,
  factoryAbi,
  gameChain,
  getExchangeAddress,
  publicClient,
  ramTokenAbi,
} from "../contract-client";
import { getRoomWallet, resolveActiveRoom, roomErrorMessage } from "../room-service";
import { swapAmountError } from "./economy";

export const usesPendingClaims = gameChain.id === hardhat.id;
export const PURCHASABLE_STUDENT_LEVEL = 1;

export interface TransactionScope {
  signal: AbortSignal;
  onStatus: (message: string) => void;
  onReceipt: (blockNumber: bigint, resetProduction?: boolean) => void;
}

async function getLastLevel(factory: Address) {
  const rateAt = (level: number) => publicClient.readContract({
    address: factory, abi: factoryAbi, functionName: "productionRates", args: [BigInt(level)],
  });
  const [third, fourth] = await Promise.all([rateAt(3), rateAt(4)]);
  if (fourth === 0n) return third === 0n ? 2 : 3;

  // CFactory configures consecutive nonzero rates and caps the number of levels at 255.
  let low = 4;
  let high = 256;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (await rateAt(middle) > 0n) low = middle;
    else high = middle;
  }
  return low;
}

export async function resolveArenaRoom(search: string) {
  const selection = await resolveActiveRoom(search);
  const [token, lastLevel, studentPrice] = await Promise.all([
    publicClient.readContract({
      address: selection.room.contractAddress, abi: classroomAbi, functionName: "ramToken",
    }),
    getLastLevel(selection.factory),
    publicClient.readContract({
      address: selection.room.contractAddress,
      abi: classroomAbi,
      functionName: "studentsPrice",
      args: [PURCHASABLE_STUDENT_LEVEL],
    }),
  ]);
  const decimals = await publicClient.readContract({ address: token, abi: ramTokenAbi, functionName: "decimals" });
  return { ...selection, token, decimals, tokenScale: 10n ** BigInt(decimals), lastLevel, studentPrice };
}

export type ArenaRoom = Awaited<ReturnType<typeof resolveArenaRoom>>;

async function resolveFreshBlock(minimumBlock?: bigint) {
  const latest = await publicClient.getBlockNumber({ cacheTime: 0 });
  if (minimumBlock !== undefined && latest < minimumBlock) return minimumBlock;
  return latest;
}

async function getQuote(room: ArenaRoom, blockNumber: bigint) {
  const address = getExchangeAddress();
  const code = await publicClient.getBytecode({ address, blockNumber });
  if (!code || code === "0x") {
    throw new Error(`O RAMExchange não foi encontrado em ${gameChain.name}. Confira o endereço do deploy.`);
  }
  const exchange = { address, abi: exchangeAbi, blockNumber } as const;
  const [token, rate, tokenScale, liquidity] = await Promise.all([
    publicClient.readContract({ ...exchange, functionName: "methods" }),
    publicClient.readContract({ ...exchange, functionName: "rateWeiPerToken" }),
    publicClient.readContract({ ...exchange, functionName: "tokenScale" }),
    publicClient.getBalance({ address, blockNumber }),
  ]);
  if (!isAddressEqual(token, room.token) || tokenScale !== room.tokenScale) {
    throw new Error("O RAMExchange está configurado para outro token RAM.");
  }
  return { address, rate, tokenScale, liquidity };
}

export async function readArenaState(room: ArenaRoom, minimumBlock?: bigint) {
  let block = await publicClient.getBlock({ blockTag: "latest" });
  if (minimumBlock !== undefined && block.number < minimumBlock) {
    block = await publicClient.getBlock({ blockNumber: minimumBlock });
  }
  const { number: blockNumber, timestamp } = block;
  const classroom = { address: room.room.contractAddress, abi: classroomAbi, blockNumber } as const;
  const counts = Array.from({ length: Math.max(3, room.lastLevel) }, (_, index) =>
    publicClient.readContract({ ...classroom, functionName: "studentsByLevel", args: [index + 1] }),
  );
  const [roster, pending, baseRate, multiplier, balance, ethBalance, exchange] = await Promise.all([
    Promise.all(counts),
    publicClient.readContract({ ...classroom, functionName: "pendingRewards" }),
    // Classroom maintains the sum of student counts times their configured level rates.
    publicClient.readContract({ ...classroom, functionName: "productionRate" }),
    publicClient.readContract({ ...classroom, functionName: "productionMultiplier" }),
    publicClient.readContract({
      address: room.token, abi: ramTokenAbi, functionName: "balanceOf", args: [room.walletAddress], blockNumber,
    }),
    publicClient.getBalance({ address: room.walletAddress, blockNumber }),
    getQuote(room, blockNumber).then(
      (quote) => ({ quote }),
      (cause: unknown) => ({ error: roomErrorMessage(cause, "Não foi possível consultar a cotação.") }),
    ),
  ]);
  return {
    blockNumber, timestamp, roster, pending, rate: baseRate * multiplier, multiplier, balance, ethBalance, exchange,
  };
}

export type ArenaSnapshot = Awaited<ReturnType<typeof readArenaState>>;

async function receive(hash: Hash, scope: TransactionScope) {
  scope.onStatus("Aguardando confirmação na rede…");
  const receipt = await publicClient.waitForTransactionReceipt({ hash, signal: scope.signal, timeout: 0 });
  scope.signal.throwIfAborted();
  if (receipt.status !== "success") {
    scope.onReceipt(receipt.blockNumber);
    throw new Error("A transação foi revertida.");
  }
  return receipt;
}

export function arenaActionError(cause: unknown) {
  if (cause instanceof BaseError && cause.walk((error) => error instanceof UserRejectedRequestError)) {
    return "Confirmação cancelada na carteira.";
  }
  return roomErrorMessage(cause, "Não foi possível concluir a operação.");
}

export async function claimRoomRewards(room: ArenaRoom, scope: TransactionScope) {
  const address = room.room.contractAddress;
  const account = room.walletAddress;
  const simulation = await publicClient.simulateContract({
    address: room.factory, abi: factoryAbi, functionName: "claimRewards", args: [address], account,
    blockTag: usesPendingClaims ? "pending" : "latest",
  }).catch((cause: unknown) => {
    if (cause instanceof BaseError && cause.walk((error) =>
      error instanceof ContractFunctionRevertedError && error.reason === "Sem recompensas pendentes",
    )) return undefined;
    throw cause;
  });
  if (!simulation) return undefined;

  const wallet = await getRoomWallet(account, scope.signal);
  scope.onStatus("Confirme a coleta na carteira.");
  const hash = await wallet.writeContract(simulation.request);
  const receipt = await receive(hash, scope);
  const event = parseEventLogs({ abi: factoryAbi, eventName: "RAMClaimed", logs: receipt.logs }).find(
    (log) => isAddressEqual(log.address, room.factory)
      && isAddressEqual(log.args.player, account)
      && isAddressEqual(log.args.classroom, address),
  );
  scope.onReceipt(receipt.blockNumber, Boolean(event));
  if (!event) throw new Error("A coleta foi confirmada, mas o evento RAMClaimed está ausente.");
  return event.args.amount;
}

export async function mergeRoomStudents(room: ArenaRoom, level: number, scope: TransactionScope) {
  const address = room.room.contractAddress;
  const account = room.walletAddress;
  const { request } = await publicClient.simulateContract({
    address: room.factory, abi: factoryAbi, functionName: "mergeStudents", args: [address, level], account,
  });
  const wallet = await getRoomWallet(account, scope.signal);
  scope.onStatus("Confirme a fusão na carteira.");
  const hash = await wallet.writeContract(request);
  const receipt = await receive(hash, scope);
  scope.onReceipt(receipt.blockNumber);
  const event = parseEventLogs({ abi: classroomAbi, eventName: "StudentsMerged", logs: receipt.logs }).find(
    (log) => isAddressEqual(log.address, address) && isAddressEqual(log.args.player, account)
      && log.args.oldLevel === level && log.args.newLevel === level + 1,
  );
  if (!event) throw new Error("A fusão foi confirmada, mas o evento StudentsMerged está ausente.");
  return { level: event.args.newLevel, blockNumber: receipt.blockNumber };
}

async function validateStudentPurchase(room: ArenaRoom, level: number, minimumBlock?: bigint) {
  const blockNumber = await resolveFreshBlock(minimumBlock);
  const classroomAddress = room.room.contractAddress;
  const token = { address: room.token, abi: ramTokenAbi, blockNumber } as const;
  const [price, balance, allowance] = await Promise.all([
    publicClient.readContract({
      address: classroomAddress, abi: classroomAbi, functionName: "studentsPrice", args: [level], blockNumber,
    }),
    publicClient.readContract({ ...token, functionName: "balanceOf", args: [room.walletAddress] }),
    publicClient.readContract({ ...token, functionName: "allowance", args: [room.walletAddress, classroomAddress] }),
  ]);
  if (price <= 0n) throw new Error("Este nível não está disponível para compra.");
  if (balance < price) throw new Error("Saldo de RAM insuficiente para comprar um estudante.");
  return { classroomAddress, price, allowance, blockNumber };
}

export async function buyRoomStudent(room: ArenaRoom, level: number, scope: TransactionScope) {
  const account = room.walletAddress;
  let { classroomAddress, price, allowance, blockNumber } = await validateStudentPurchase(room, level);

  if (allowance < price) {
    const { request } = await publicClient.simulateContract({
      address: room.token, abi: ramTokenAbi, functionName: "approve", args: [classroomAddress, price], account,
    });
    const wallet = await getRoomWallet(account, scope.signal);
    scope.onStatus("Autorize o gasto de RAM na carteira.");
    const hash = await wallet.writeContract(request);
    const receipt = await receive(hash, scope);
    scope.onReceipt(receipt.blockNumber);
    ({ price, allowance, blockNumber } = await validateStudentPurchase(room, level, receipt.blockNumber));
    if (allowance < price) throw new Error("A autorização de RAM ainda não ficou disponível na rede.");
  }

  const { request } = await publicClient.simulateContract({
    address: room.factory,
    abi: factoryAbi,
    functionName: "buyStudent",
    args: [classroomAddress, level],
    account,
    blockNumber,
  });
  const wallet = await getRoomWallet(account, scope.signal);
  scope.onStatus("Confirme a compra do estudante na carteira.");
  const hash = await wallet.writeContract(request);
  const receipt = await receive(hash, scope);
  const event = parseEventLogs({ abi: classroomAbi, eventName: "PurchasedStudent", logs: receipt.logs }).find(
    (log) =>
      isAddressEqual(log.address, classroomAddress) &&
      isAddressEqual(log.args.player, account) &&
      isAddressEqual(log.args.classroom, classroomAddress) &&
      log.args.level === BigInt(level),
  );
  scope.onReceipt(receipt.blockNumber);
  if (!event) throw new Error("A compra foi confirmada, mas o evento PurchasedStudent está ausente.");
  return { level: Number(event.args.level), price, blockNumber: receipt.blockNumber };
}

async function validateSwap(room: ArenaRoom, amount: bigint, minimumBlock?: bigint) {
  const blockNumber = await resolveFreshBlock(minimumBlock);
  const address = getExchangeAddress();
  const token = { address: room.token, abi: ramTokenAbi, blockNumber } as const;
  const [quote, balance, allowance] = await Promise.all([
    getQuote(room, blockNumber),
    publicClient.readContract({ ...token, functionName: "balanceOf", args: [room.walletAddress] }),
    publicClient.readContract({ ...token, functionName: "allowance", args: [room.walletAddress, address] }),
  ]);
  const error = swapAmountError(amount, balance, quote);
  if (error) throw new Error(error);
  return { address, allowance, blockNumber };
}

export async function swapRoomRam(room: ArenaRoom, amount: bigint, scope: TransactionScope) {
  const account = room.walletAddress;
  let { address, allowance, blockNumber } = await validateSwap(room, amount);
  if (allowance < amount) {
    const { request } = await publicClient.simulateContract({
      address: room.token, abi: ramTokenAbi, functionName: "approve", args: [address, amount], account,
    });
    const wallet = await getRoomWallet(account, scope.signal);
    scope.onStatus("Autorize o valor de RAM na carteira.");
    const hash = await wallet.writeContract(request);
    const receipt = await receive(hash, scope);
    scope.onReceipt(receipt.blockNumber);
    ({ allowance, blockNumber } = await validateSwap(room, amount, receipt.blockNumber));
    if (allowance < amount) throw new Error("A autorização de RAM ainda não ficou disponível na rede.");
  }

  const { request } = await publicClient.simulateContract({
    address, abi: exchangeAbi, functionName: "changeRamForETH", args: [amount], account, blockNumber,
  });
  const wallet = await getRoomWallet(account, scope.signal);
  scope.onStatus("Confirme a troca na carteira.");
  const hash = await wallet.writeContract(request);
  const receipt = await receive(hash, scope);
  const event = parseEventLogs({ abi: exchangeAbi, eventName: "ExchangeRealizado", logs: receipt.logs }).find(
    (log) => isAddressEqual(log.address, address) && isAddressEqual(log.args.usuario, account)
      && log.args.quantidadeRam === amount,
  );
  scope.onReceipt(receipt.blockNumber);
  if (!event) throw new Error("A troca foi confirmada, mas o evento ExchangeRealizado está ausente.");
  return {
    ramAmount: event.args.quantidadeRam,
    ethAmount: event.args.valorEth,
    blockNumber: receipt.blockNumber,
  };
}
