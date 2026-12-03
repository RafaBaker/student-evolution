import { getAddress, isAddress, isAddressEqual, zeroAddress, type Address } from "viem";

export function parseIssuerAddress(raw: string) {
  const address = raw.trim();
  if (!isAddress(address) || isAddressEqual(address, zeroAddress)) return undefined;
  return getAddress(address);
}

export async function isRegisteredIssuer(room: Address, token: Address, readFactoryToken: () => Promise<Address>,
  readOwner: (room: Address) => Promise<Address>) {
  const [factoryToken, owner] = await Promise.all([readFactoryToken(), readOwner(room)]);
  if (!isAddressEqual(factoryToken, token)) throw new Error("A CFactory usa outro token RAM.");
  return !isAddressEqual(owner, zeroAddress);
}
