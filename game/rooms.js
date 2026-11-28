import {
  connectSimulatedWallet,
  createSimulatedRoom,
  disconnectSimulatedWallet,
  getConnectedWallet,
  getPlayerRooms,
  setSelectedRoom,
  shortenAddress,
} from "./mock-factory.js";

const walletPill = document.getElementById("connected-wallet-pill");
const disconnectBtn = document.getElementById("disconnect-btn");
const createRoomBtn = document.getElementById("create-room-btn");
const roomsCountEl = document.getElementById("rooms-count");
const roomsStatusEl = document.getElementById("rooms-status");
const roomsGridEl = document.getElementById("rooms-grid");

function ensureWalletForScreen() {
  const connected = getConnectedWallet();
  if (connected) {
    return connected;
  }
  // Facilita debug caso rooms.html seja aberto diretamente no navegador
  return connectSimulatedWallet().address;
}

function enterRoom(room) {
  setSelectedRoom(room.contractAddress);
  const url = `./arena.html?room=${encodeURIComponent(room.contractAddress)}`;
  window.location.href = url;
}

function createRoomCardElement(room) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "room-card";
  card.setAttribute("aria-label", `Entrar na ${room.name}`);

  card.innerHTML = `
    <div class="room-card-header">
      <span class="room-name"></span>
      <span class="room-badge">Ativa</span>
    </div>
    <div class="room-meta">
      <span class="room-address-label">Contrato da Sala (Simulado)</span>
      <span class="room-address"></span>
      <span class="room-created"></span>
    </div>
    <span class="room-enter-cta">
      <span>Entrar na Sala</span>
      <span aria-hidden="true">&rarr;</span>
    </span>
  `;

  card.querySelector(".room-name").textContent = room.name;
  card.querySelector(".room-address").textContent = shortenAddress(room.contractAddress);
  card.querySelector(".room-address").title = room.contractAddress;
  card.querySelector(".room-created").textContent = room.createdAt;

  card.addEventListener("click", () => {
    enterRoom(room);
  });

  return card;
}

function renderRooms(walletAddress) {
  const rooms = getPlayerRooms(walletAddress);

  if (roomsCountEl) {
    roomsCountEl.textContent = String(rooms.length);
  }

  if (!roomsGridEl) {
    return;
  }

  roomsGridEl.replaceChildren();
  for (const room of rooms) {
    roomsGridEl.appendChild(createRoomCardElement(room));
  }
}

function initRoomsScreen() {
  const walletAddress = ensureWalletForScreen();

  if (walletPill) {
    walletPill.textContent = shortenAddress(walletAddress);
    walletPill.title = `Carteira simulada: ${walletAddress}`;
  }

  renderRooms(walletAddress);

  if (disconnectBtn) {
    disconnectBtn.addEventListener("click", () => {
      disconnectSimulatedWallet();
      window.location.href = "./index.html";
    });
  }

  if (createRoomBtn) {
    createRoomBtn.addEventListener("click", () => {
      const newRoom = createSimulatedRoom(walletAddress);
      renderRooms(walletAddress);
      if (roomsStatusEl) {
        roomsStatusEl.textContent = `${newRoom.name} (${shortenAddress(newRoom.contractAddress)}) instanciada no mapping simulado!`;
      }
    });
  }
}

initRoomsScreen();
