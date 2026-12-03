import { useEffect, useState, useSyncExternalStore } from "react";
import type { Address } from "viem";
import { exchangeAbi, gameChain, getExchangeAddress, publicClient, ramTokenAbi, ramTokenAddress } from "../contract-client";
import { getConnectedWallet, restoreConnectedWallet, subscribeWalletSession } from "../room-service";
import { readAdminPermissions } from "./admin-access";

export async function assertAdminNetwork() {
  if (await publicClient.getChainId() !== gameChain.id) {
    throw new Error(`O RPC deve estar na rede ${gameChain.name}.`);
  }
}

type AccessResult = { account: Address; token: boolean | undefined; exchange: boolean | undefined };

export function useAdminAccess() {
  const account = useSyncExternalStore(subscribeWalletSession, getConnectedWallet);
  const [result, setResult] = useState<AccessResult>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function verify(account: Address) {
      const restored = await restoreConnectedWallet();
      if (signal.aborted || restored !== account) return;
      await assertAdminNetwork();
      const permissions = await readAdminPermissions(
        account,
        () => publicClient.readContract({ address: ramTokenAddress, abi: ramTokenAbi, functionName: "admin" }),
        () => publicClient.readContract({ address: getExchangeAddress(), abi: exchangeAbi, functionName: "admin" }),
      );
      if (!signal.aborted) setResult({ account, ...permissions });
    }

    void verify(account).catch(() => {
      if (!signal.aborted) setResult({ account, token: undefined, exchange: undefined });
    });
    return () => controller.abort();
  }, [account, attempt]);

  const permissions = result?.account === account ? result : undefined;
  return {
    account,
    permissions,
    retry() {
      setResult(undefined);
      setAttempt((current) => current + 1);
    },
  };
}
