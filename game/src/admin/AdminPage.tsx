import { Link, Navigate } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button";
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
    <div className="rooms-page">
      <main className="rooms-container">
        <header className="topbar">
          <h1>Admin</h1>
          <Link className={buttonVariants({ variant: "outline", size: "sm" })} to="/salas">Voltar para salas</Link>
        </header>
        {unavailable ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert">Não foi possível verificar todas as permissões na rede.</p>
            <Button variant="outline" type="button" onClick={retry}>Tentar novamente</Button>
          </div>
        ) : null}
        {permissions.exchange ? <h2>RAMExchange</h2> : null}
        {permissions.token ? <h2>RAMToken</h2> : null}
      </main>
    </div>
  );
}
