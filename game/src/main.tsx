import { lazy, StrictMode, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { LoginPage } from "./LoginPage";
import { watchWalletSession } from "./room-service";
import { RoomsPage } from "./RoomsPage";
import "./styles/base.css";

const ArenaPage = lazy(() => import("./arena/ArenaPage"));
const Router = import.meta.env.BASE_URL === "/" ? BrowserRouter : HashRouter;

function LegacyRedirect({ pathname }: { pathname: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname, search, hash }} replace />;
}

function WalletChanges() {
  const navigate = useNavigate();

  useEffect(
    () => watchWalletSession(() => navigate("/", { replace: true })),
    [navigate],
  );

  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Router>
      <WalletChanges />
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/salas" element={<RoomsPage />} />
        <Route
          path="/arena"
          element={
            <Suspense fallback={<p className="route-status" role="status">Carregando arena…</p>}>
              <ArenaPage />
            </Suspense>
          }
        />
        <Route path="/index.html" element={<LegacyRedirect pathname="/" />} />
        <Route path="/rooms.html" element={<LegacyRedirect pathname="/salas" />} />
        <Route path="/arena.html" element={<LegacyRedirect pathname="/arena" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  </StrictMode>,
);
