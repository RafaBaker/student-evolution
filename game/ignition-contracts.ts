import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { getAddress, isAddress, zeroAddress, type Address } from "viem";
import { hardhat, sepolia } from "viem/chains";

type Deployment = {
  id: string;
  directory: string;
  addresses: Record<string, string>;
};

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`Não foi possível ler o registro do Ignition em ${path}.`, { cause: error });
  }
}

function readDeployment(root: string, id: string): Deployment {
  const directory = join(root, id);
  const addresses = readJson(join(directory, "deployed_addresses.json"));
  if (!addresses || typeof addresses !== "object" || Array.isArray(addresses)
    || Object.values(addresses).some((address) => typeof address !== "string")) {
    throw new Error(`Lista de endereços inválida no deploy ${id}.`);
  }
  return { id, directory, addresses: addresses as Record<string, string> };
}

function readChainId(deployment: Deployment): number {
  const path = join(deployment.directory, "journal.jsonl");
  try {
    const firstEntry = readFileSync(path, "utf8").trimStart().split("\n", 1)[0];
    const entry = JSON.parse(firstEntry);
    if (entry.type === "DEPLOYMENT_INITIALIZE" && Number.isInteger(entry.chainId)) return entry.chainId;
  } catch (error) {
    throw new Error(`Não foi possível verificar a rede do deploy ${deployment.id} em ${path}.`, { cause: error });
  }
  throw new Error(`O journal do deploy ${deployment.id} não informa o chain ID.`);
}

function readAddress(value: string | undefined, label: string): Address {
  if (!value || !isAddress(value) || value.toLowerCase() === zeroAddress) {
    throw new Error(`Endereço ausente ou inválido em ${label}.`);
  }
  return getAddress(value);
}

function readArtifact(deployment: Deployment, key: string) {
  const path = join(deployment.directory, "artifacts", `${key}.json`);
  const artifact = readJson(path);
  if (!artifact || typeof artifact !== "object" || !("abi" in artifact) || !Array.isArray(artifact.abi)
    || artifact.abi.length === 0 || !("contractName" in artifact) || typeof artifact.contractName !== "string") {
    throw new Error(`Artefato sem ABI válida em ${path}.`);
  }
  return { contractName: artifact.contractName, abi: artifact.abi };
}

function contractFrom(deployment: Deployment, key: string, contractName: string) {
  const address = readAddress(deployment.addresses[key], `${deployment.id}/${key}`);
  const artifact = readArtifact(deployment, key);
  if (artifact.contractName !== contractName) {
    throw new Error(`O artefato ${deployment.id}/${key} deve ser de ${contractName}.`);
  }
  return { address, abi: artifact.abi, deployment };
}

function resolveContract(
  root: string,
  chainId: number,
  deployment: Deployment,
  contractName: string,
  variable: string,
  override: string | undefined,
) {
  const key = `RAMEvolution#${contractName}`;
  const value = override?.trim();
  if (!value) return contractFrom(deployment, key, contractName);

  const address = readAddress(value, variable);
  if (deployment.addresses[key]?.toLowerCase() === address.toLowerCase()) {
    return contractFrom(deployment, key, contractName);
  }

  const matches: ReturnType<typeof contractFrom>[] = [];
  const normalized = address.toLowerCase();
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !existsSync(join(root, entry.name, "deployed_addresses.json"))) continue;
    const candidate = entry.name === deployment.id ? deployment : readDeployment(root, entry.name);
    const keys = Object.entries(candidate.addresses)
      .filter(([, recorded]) => recorded.toLowerCase() === normalized)
      .map(([id]) => id);
    if (keys.length === 0 || readChainId(candidate) !== chainId) continue;
    for (const id of keys) {
      const artifact = readArtifact(candidate, id);
      if (artifact.contractName === contractName) matches.push({ address, abi: artifact.abi, deployment: candidate });
    }
  }

  if (matches.length === 0) {
    throw new Error(`${variable} (${address}) não corresponde a um registro de ${contractName} no Ignition para a rede ${chainId}.`);
  }
  if (matches.length > 1) {
    const preferred = matches.filter((match) => match.deployment.id === deployment.id);
    if (preferred.length === 1) return preferred[0];
    throw new Error(`${variable} (${address}) aparece em vários deploys da rede ${chainId}. Selecione o registro com VITE_DEPLOYMENT_ID.`);
  }
  return matches[0];
}

function writeIfChanged(path: string, content: string) {
  if (existsSync(path) && readFileSync(path, "utf8") === content) return;
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, content);
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export function generateGameContracts(gameRoot: string, env: Record<string, string | undefined>) {
  const network = env.VITE_NETWORK ?? "hardhat";
  if (network !== "hardhat" && network !== "sepolia") throw new Error(`Rede inválida: ${network}`);

  const chainId = network === "sepolia" ? sepolia.id : hardhat.id;
  const configuredId = env.VITE_DEPLOYMENT_ID?.trim();
  const id = configuredId || `chain-${chainId}`;
  if (id !== basename(id) || id === "." || id === "..") throw new Error(`VITE_DEPLOYMENT_ID inválido: ${id}`);

  const root = join(gameRoot, "..", "ignition", "deployments");
  const selected = readDeployment(root, id);
  const recordedChain = readChainId(selected);
  if (recordedChain !== chainId) {
    throw new Error(`O deploy ${id} pertence à rede ${recordedChain}. O jogo espera a rede ${chainId} (${network}).`);
  }

  const factory = resolveContract(root, chainId, selected, "CFactory", "VITE_FACTORY_ADDRESS", env.VITE_FACTORY_ADDRESS);
  if (configuredId && factory.deployment.id !== id) {
    throw new Error(`VITE_FACTORY_ADDRESS aponta para o deploy ${factory.deployment.id}, mas VITE_DEPLOYMENT_ID seleciona ${id}.`);
  }
  const exchange = resolveContract(root, chainId, factory.deployment, "RAMExchange", "VITE_EXCHANGE_ADDRESS", env.VITE_EXCHANGE_ADDRESS);
  const classroom = contractFrom(factory.deployment, "RAMEvolution#ClassroomImplementation", "Classroom");
  const ramToken = contractFrom(factory.deployment, "RAMEvolution#RAMToken", "RAMToken");

  const abis = { factoryAbi: factory.abi, classroomAbi: classroom.abi, ramTokenAbi: ramToken.abi, exchangeAbi: exchange.abi };
  const source = [
    "// Gerado a partir dos registros do Ignition.",
    'import type { Abi, Address } from "viem";',
    `export const factoryAddress: Address = ${JSON.stringify(factory.address)};`,
    `export const exchangeAddress: Address = ${JSON.stringify(exchange.address)};`,
    `export const ramTokenAddress: Address = ${JSON.stringify(ramToken.address)};`,
    ...Object.entries(abis).map(([name, abi]) => `export const ${name} = ${JSON.stringify(abi, null, 2)} as const satisfies Abi;`),
    "",
  ].join("\n");

  const directory = join(gameRoot, "generated");
  mkdirSync(directory, { recursive: true });
  const file = `contracts-${createHash("sha256").update(source).digest("hex")}`;
  const snapshot = join(directory, `${file}.ts`);
  writeIfChanged(snapshot, source);
  writeIfChanged(join(directory, "contracts.ts"), `export * from "./${file}";\n`);
  return snapshot;
}
