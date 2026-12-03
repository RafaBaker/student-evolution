import { exchangeAddress, factoryAddress } from "#game-contracts";
import { createPublicClient, http } from "viem";
import { hardhat, sepolia } from "viem/chains";

export { classroomAbi, exchangeAbi, factoryAbi, factoryAddress, ramTokenAbi, ramTokenAddress } from "#game-contracts";

const network = import.meta.env.VITE_NETWORK ?? "hardhat";
if (network !== "hardhat" && network !== "sepolia") {
  throw new Error(`Rede inválida: ${network}`);
}

export const gameChain = network === "sepolia" ? sepolia : hardhat;
export const publicClient = createPublicClient({
  chain: gameChain,
  transport: http(import.meta.env.VITE_RPC_URL?.trim() || undefined),
});

export function getExchangeAddress() {
  return exchangeAddress;
}

export async function assertGameRpcNetwork() {
  if (await publicClient.getChainId() !== gameChain.id) {
    throw new Error(`O RPC deve estar na rede ${gameChain.name}.`);
  }
}

export async function getFactoryAddress() {
  const [chainId, code] = await Promise.all([
    publicClient.getChainId(),
    publicClient.getBytecode({ address: factoryAddress }),
  ]);
  if (chainId !== gameChain.id) {
    throw new Error(`O RPC está na rede ${chainId}. O jogo espera ${gameChain.name} (${gameChain.id}).`);
  }
  if (!code || code === "0x") {
    throw new Error(`A CFactory não foi encontrada em ${gameChain.name}. Confira o endereço do deploy.`);
  }
  return factoryAddress;
}
