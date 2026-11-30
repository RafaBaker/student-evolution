import { useState } from "react";
import { useNavigate } from "react-router";
import { connect } from "./room-service";
import "./styles/login.css";

export function LoginPage() {
  const navigate = useNavigate();
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");

  async function enter() {
    setConnecting(true);
    setError("");
    try {
      await connect();
      navigate("/salas");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível conectar a carteira.");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="login-page">
      <main className="login-card" aria-labelledby="login-title">
        <span className="sim-badge">Salas simuladas</span>
        <div className="characters-showcase" aria-hidden="true">
          <div className="sprite-preview sprite-preview--student" />
          <span className="evolution-arrow">→</span>
          <div className="sprite-preview sprite-preview--intern" />
          <span className="evolution-arrow">→</span>
          <div className="sprite-preview sprite-preview--senior" />
        </div>
        <h1 id="login-title">Student Evolution</h1>
        <p className="login-desc">
          Conecte sua carteira para visualizar suas salas instanciadas e evoluir seus
          personagens gerando tokens <strong>RAM</strong>.
        </p>
        <button id="connect-wallet-btn" className="connect-btn" type="button" disabled={connecting} onClick={enter}>
          {connecting ? "Conectando carteira…" : "Conectar Carteira"}
        </button>
        <p id="login-status" className="login-status" aria-live="polite">
          {error}
        </p>
      </main>
    </div>
  );
}
