import { isAddressEqual, type Address } from "viem";

export async function readAdminPermissions(
  account: Address,
  readTokenAdmin: () => Promise<Address>,
  readExchangeAdmin: () => Promise<Address>,
) {
  const [token, exchange] = await Promise.allSettled([readTokenAdmin(), readExchangeAdmin()]);
  return {
    token: token.status === "fulfilled" ? isAddressEqual(token.value, account) : undefined,
    exchange: exchange.status === "fulfilled" ? isAddressEqual(exchange.value, account) : undefined,
  };
}
