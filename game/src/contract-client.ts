import { createPublicClient, getAddress, http, isAddress, isAddressEqual, parseAbi, zeroAddress } from "viem";
import { hardhat, sepolia } from "viem/chains";

const network = import.meta.env.VITE_NETWORK ?? "hardhat";
if (network !== "hardhat" && network !== "sepolia") {
  throw new Error(`Rede inválida: ${network}`);
}

export const gameChain = network === "sepolia" ? sepolia : hardhat;
export const publicClient = createPublicClient({
  chain: gameChain,
  transport: http(import.meta.env.VITE_RPC_URL?.trim() || undefined),
});

const deployments = import.meta.glob<Record<string, string>>(
  "../../ignition/deployments/chain-*/deployed_addresses.json",
  { eager: true, import: "default" },
);

export const factoryAbi = parseAbi([
  "function getClassrooms(address player) view returns (address[])",
  "function createClassroom() returns (address)",
  "function productionRates(uint256 level) view returns (uint128)",
  "function mergeStudents(address classroom, uint8 level)",
  "function buyStudent(address classroom, uint8 level)",
  "function claimRewards(address classroom) returns (uint256)",
  "event ClassroomCreated(address indexed player, address indexed classroom)",
  "event RAMClaimed(address indexed player, address indexed classroom, uint256 amount)",
]);

export const classroomAbi = parseAbi([
  "function studentsByLevel(uint8 level) view returns (uint256)",
  "function studentsPrice(uint8 level) view returns (uint256)",
  "function pendingRewards() view returns (uint256)",
  "function ramToken() view returns (address)",
  "function productionRate() view returns (uint256)",
  "function productionMultiplier() view returns (uint256)",
  "event StudentsMerged(address indexed player, uint8 oldLevel, uint8 newLevel)",
  "event PurchasedStudent(address indexed player, address classroom, uint256 level)",
]);

export const ramTokenAbi = parseAbi([
  "function decimals() view returns (uint8)",
  "function balanceOf(address owner) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 value) returns (bool)",
  "function transferFrom(address from, address to, uint256 value) returns (bool)",
  "function burn(uint256 value)",
]);

export const exchangeAbi = parseAbi([
  "function methods() view returns (address)",
  "function rateWeiPerToken() view returns (uint256)",
  "function tokenScale() view returns (uint256)",
  "function changeRamForETH(uint256 qtd)",
  "event ExchangeRealizado(address indexed usuario, uint256 quantidadeRam, uint256 valorEth)",
]);

function deploymentAddress(contract: string, variable: string, override?: string) {
  const deploymentPath = `../../ignition/deployments/chain-${gameChain.id}/deployed_addresses.json`;
  const configuredAddress = override?.trim() || deployments[deploymentPath]?.[`RAMEvolution#${contract}`];
  if (!configuredAddress || !isAddress(configuredAddress) || isAddressEqual(configuredAddress, zeroAddress)) {
    throw new Error(`Configure ${variable} com o endereço de ${contract} em ${gameChain.name}.`);
  }
  return getAddress(configuredAddress);
}

export function getExchangeAddress() {
  return deploymentAddress("RAMExchange", "VITE_EXCHANGE_ADDRESS", import.meta.env.VITE_EXCHANGE_ADDRESS);
}

export async function getFactoryAddress() {
  const address = deploymentAddress("CFactory", "VITE_FACTORY_ADDRESS", import.meta.env.VITE_FACTORY_ADDRESS);
  const [chainId, code] = await Promise.all([
    publicClient.getChainId(),
    publicClient.getBytecode({ address }),
  ]);
  if (chainId !== gameChain.id) {
    throw new Error(`O RPC está na rede ${chainId}. O jogo espera ${gameChain.name} (${gameChain.id}).`);
  }
  if (!code || code === "0x") {
    throw new Error(`A CFactory não foi encontrada em ${gameChain.name}. Confira o endereço do deploy.`);
  }
  return address;
}
