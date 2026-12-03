import { lazy, StrictMode, Suspense, useEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { LoginPage } from "./LoginPage";
import { getConnectedWallet, subscribeWalletSession, watchWalletSession } from "./room-service";
import { RoomsPage } from "./RoomsPage";
import "./styles/base.css";

const ArenaPage = lazy(() => import("./arena/ArenaPage"));
const AdminPage = lazy(() => import("./admin/AdminPage"));
const Router = import.meta.env.BASE_URL === "/" ? BrowserRouter : HashRouter;

function LegacyRedirect({ pathname }: { pathname: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname, search, hash }} replace />;
}

function GameRoutes() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const wallet = useSyncExternalStore(subscribeWalletSession, getConnectedWallet);

  useEffect(
    () => watchWalletSession((address) => {
      if (!address || pathname !== "/admin") navigate(address ? "/salas" : "/", { replace: true });
    }),
    [navigate, pathname],
  );

  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/salas" element={<RoomsPage key={wallet} />} />
      <Route path="/admin" element={
        <Suspense fallback={<p className="route-status" role="status">Carregando painel…</p>}>
          <AdminPage key={wallet} />
        </Suspense>
      } />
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
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Router>
      <GameRoutes />
    </Router>
  </StrictMode>,
);
