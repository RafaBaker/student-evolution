import { formatUnits, maxUint256, parseUnits } from "viem";

export const MULTIPLIER_SCALE = 100n;

export interface ExchangeQuote {
  rate: bigint;
  tokenScale: bigint;
  liquidity: bigint;
}

export function formatAmount(value: bigint, decimals: number) {
  return formatUnits(value, decimals).replace(".", ",");
}

export function levelName(level: number) {
  return ["Estudante", "Estagiário", "Sênior"][level - 1] ?? `Nível ${level}`;
}

export function quoteWei(amount: bigint, { rate, tokenScale }: ExchangeQuote) {
  return amount * rate / tokenScale;
}

export function swapAmountError(amount: bigint, balance: bigint, quote: ExchangeQuote) {
  if (amount <= 0n) return "Informe uma quantidade maior que zero.";
  if (amount > balance) return "Saldo de RAM insuficiente para essa troca.";
  if (amount * quote.rate > maxUint256) return "O valor informado excede o limite da troca.";
  const eth = quoteWei(amount, quote);
  if (eth === 0n) return "O valor informado rende menos de 1 wei.";
  if (eth > quote.liquidity) return "Liquidez insuficiente para essa troca.";
  return "";
}

export function getSwapQuote(input: string, decimals: number, balance: bigint, quote: ExchangeQuote) {
  const normalized = input.trim().replace(",", ".");
  if (!normalized) return { amount: 0n, eth: 0n, error: "" };
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return { amount: 0n, eth: 0n, error: "Informe uma quantidade válida de RAM." };
  }
  if ((normalized.split(".")[1]?.length ?? 0) > decimals) {
    return { amount: 0n, eth: 0n, error: `Use até ${decimals} casas decimais.` };
  }
  const amount = parseUnits(normalized, decimals);
  return { amount, eth: quoteWei(amount, quote), error: swapAmountError(amount, balance, quote) };
}
