export const STUDENT_COST = 1;
export const MILLI_ETH_PER_RAM = 1;

export interface Balance {
  ram: number;
  milliEth: number;
}

export function formatEth(milliEth: number): string {
  return `${(milliEth / 1000).toFixed(3)} ETH`;
}

export function getSwapQuote(input: string, ramBalance: number) {
  const raw = input.trim();
  if (!raw) return { amount: 0, milliEth: 0, error: "" };

  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { amount: 0, milliEth: 0, error: "Informe uma quantidade maior que zero." };
  }
  if (!Number.isSafeInteger(amount)) {
    return { amount: 0, milliEth: 0, error: "Digite um valor inteiro de RAM." };
  }

  return {
    amount,
    milliEth: amount * MILLI_ETH_PER_RAM,
    error: amount > ramBalance ? "Saldo de RAM insuficiente para essa troca." : "",
  };
}

export function createArenaEconomy() {
  let balance: Balance = { ram: 0, milliEth: 0 };

  return {
    getBalance: () => balance,
    collect(amount: number) {
      balance = { ...balance, ram: balance.ram + amount };
      return balance;
    },
    buyStudent(spawnStudent: () => void) {
      if (balance.ram < STUDENT_COST) return null;

      const previousBalance = balance;
      balance = { ...balance, ram: balance.ram - STUDENT_COST };
      try {
        spawnStudent();
      } catch (error) {
        balance = previousBalance;
        throw error;
      }
      return balance;
    },
    swap(input: string) {
      const quote = getSwapQuote(input, balance.ram);
      if (!quote.amount || quote.error) return null;

      balance = {
        ram: balance.ram - quote.amount,
        milliEth: balance.milliEth + quote.milliEth,
      };
      return { balance, amount: quote.amount, milliEth: quote.milliEth };
    },
  };
}
