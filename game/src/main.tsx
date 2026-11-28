import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { LoginPage } from "./LoginPage";
import { RoomsPage } from "./RoomsPage";
import "./styles/base.css";

const ArenaPage = lazy(() => import("./arena/ArenaPage"));

function LegacyRedirect({ pathname }: { pathname: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname, search, hash }} replace />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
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
    </BrowserRouter>
  </StrictMode>,
);
