import {
  connectSimulatedWallet,
  getConnectedWallet,
  shortenAddress,
} from "./mock-factory.js";

const connectWalletBtn = document.getElementById("connect-wallet-btn");
const loginStatus = document.getElementById("login-status");

function initLoginScreen() {
  const existingWallet = getConnectedWallet();
  if (existingWallet && loginStatus) {
    loginStatus.textContent = `Sessão simulada disponível (${shortenAddress(existingWallet)}). Clique para entrar.`;
  }

  if (!connectWalletBtn) {
    return;
  }

  connectWalletBtn.addEventListener("click", () => {
    connectWalletBtn.disabled = true;
    connectWalletBtn.textContent = "Conectando carteira (simulação)...";

    const { address } = connectSimulatedWallet();
    if (loginStatus) {
      loginStatus.textContent = `Carteira simulada conectada: ${shortenAddress(address)}`;
    }

    window.setTimeout(() => {
      window.location.href = "./rooms.html";
    }, 220);
  });
}

initLoginScreen();
