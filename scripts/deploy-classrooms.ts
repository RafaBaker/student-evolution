import { network } from "hardhat";
import { getAddress, isAddressEqual, maxUint128, parseUnits, zeroAddress } from "viem";

const rawRates = process.env.RAM_PRODUCTION_RATES?.split(",").map((rate) => rate.trim()) ?? [];
if (rawRates.length < 2 || rawRates.length > 255) {
  throw new Error("Informe de 2 a 255 taxas por nível em RAM_PRODUCTION_RATES, separadas por vírgulas.");
}

const productionRates = rawRates.map((rate) => {
  if (!/^\d+(\.\d{1,18})?$/.test(rate)) {
    throw new Error(`Taxa inválida em RAM_PRODUCTION_RATES: ${rate}`);
  }
  const amount = parseUnits(rate, 18);
  if (amount === 0n || amount > maxUint128) {
    throw new Error(`Taxa fora do intervalo em RAM_PRODUCTION_RATES: ${rate}`);
  }
  return amount;
});

const rawTokenAddress = process.env.RAM_TOKEN_ADDRESS?.trim();
const tokenAddress = rawTokenAddress ? getAddress(rawTokenAddress) : undefined;

const { viem, networkName } = await network.create();
const publicClient = await viem.getPublicClient();
const chainId = await publicClient.getChainId();

console.log(`Rede ${networkName} (chain ID ${chainId})`);

const [deployer] = await viem.getWalletClients();
const ramToken = tokenAddress
  ? await viem.getContractAt("RAMToken", tokenAddress)
  : await viem.deployContract("RAMToken");
console.log(`RAMToken ${ramToken.address}`);

if (!isAddressEqual(await ramToken.read.admin(), deployer.account.address)) {
  throw new Error("Use a conta admin do RAMToken para configurar a Factory.");
}

const trustedFactory = await ramToken.read.trustedFactory();
if (!isAddressEqual(trustedFactory, zeroAddress)) {
  throw new Error(`Este RAMToken já confia na Factory ${trustedFactory}.`);
}

const factory = await viem.deployContract("CFactory", [ramToken.address, productionRates]);
console.log(`CFactory ${factory.address}`);

const classroomImplementation = await factory.read.template();
console.log(`Implementação de Classroom ${classroomImplementation}`);

const hash = await ramToken.write.setTrustedFactory([factory.address]);
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== "success") {
  throw new Error(`Falha ao registrar a Factory no RAMToken (transação ${hash}).`);
}
console.log("Factory autorizada a registrar salas emissoras de RAM.");
