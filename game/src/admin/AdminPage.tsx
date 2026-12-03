import { Link, Navigate } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button";
import { gameChain } from "../contract-client";
import { ExchangeAdmin } from "./ExchangeAdmin";
import { TokenAdmin } from "./TokenAdmin";
import { useAdminAccess } from "./useAdminAccess";

export default function AdminPage() {
  const { account, permissions, retry } = useAdminAccess();
  if (!account) return <Navigate to="/" replace />;
  if (!permissions) return <p className="route-status" role="status">Verificando permissões…</p>;
  const unavailable = permissions.token === undefined || permissions.exchange === undefined;
  if (!permissions.token && !permissions.exchange && !unavailable) {
    return <Navigate to="/salas" replace />;
  }

  return (
    <div className="rooms-page dark">
      <main className="rooms-container">
        <header className="topbar">
          <div className="min-w-0">
            <h1>Admin</h1>
            <p className="topbar-subtitle">Rede {gameChain.name} ({gameChain.id})</p>
            <code className="text-xs wrap-anywhere" title={account}>{account}</code>
          </div>
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} to="/salas">Voltar para salas</Link>
        </header>
        {unavailable ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert">Não foi possível verificar todas as permissões na rede.</p>
            <Button variant="outline" type="button" onClick={retry}>Tentar novamente</Button>
          </div>
        ) : null}
        {permissions.exchange ? <ExchangeAdmin account={account} /> : null}
        {permissions.token ? <TokenAdmin account={account} /> : null}
      </main>
    </div>
  );
}
