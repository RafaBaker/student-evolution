import { useRef, useState, useSyncExternalStore } from "react";
import { PlusIcon } from "lucide-react";
import { useNavigate } from "react-router";
import type { Address } from "viem";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import {
  connect,
  getWalletSession,
  roomErrorMessage,
  shortenAddress,
  subscribeWalletSession,
  switchWallet,
} from "../room-service";

const connectOption = "Conectar outra carteira";
type WalletOption = Address | typeof connectOption;
type WalletGroup = { label: string; items: readonly WalletOption[] };

export function WalletSwitcher() {
  const navigate = useNavigate();
  const { address, accounts } = useSyncExternalStore(subscribeWalletSession, getWalletSession);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

  if (!address || !accounts.length) return null;

  const groups: WalletGroup[] = [
    { label: "Carteiras conectadas", items: accounts },
    { label: "Conexão", items: [connectOption] },
  ];

  async function select(option: WalletOption | null) {
    if (!option || option === address || pending.current) return;
    setError("");

    try {
      if (option === connectOption) {
        pending.current = true;
        setConnecting(true);
        const { address: connected } = await connect(true);
        if (connected === address) return;
      } else {
        switchWallet(option);
      }
      navigate("/salas", { replace: true });
    } catch (cause) {
      setError(roomErrorMessage(cause, "Não foi possível atualizar a carteira."));
    } finally {
      pending.current = false;
      setConnecting(false);
    }
  }

  return (
    <div className="grid gap-1">
      <Combobox items={groups} value={address} onValueChange={select} disabled={connecting}>
        <ComboboxTrigger
          render={<Button type="button" variant="outline" size="sm" className="justify-self-start" />}
          aria-label={`Trocar carteira (${shortenAddress(address)})`}
          title={address}
        >
          {connecting ? "Conectando…" : <span className="font-mono">{shortenAddress(address)}</span>}
        </ComboboxTrigger>
        <ComboboxContent align="end" className="w-64">
          <ComboboxInput aria-label="Buscar carteira" placeholder="Buscar carteira…" showTrigger={false} />
          <ComboboxEmpty>Nenhuma carteira encontrada.</ComboboxEmpty>
          <ComboboxList>
            {(group: WalletGroup) => (
              <ComboboxGroup key={group.label} items={group.items} aria-label={group.label}>
                <ComboboxCollection>
                  {(option: WalletOption) => (
                    <ComboboxItem key={option} value={option} title={option}>
                      {option === connectOption ? (
                        <><PlusIcon aria-hidden="true" />{option}</>
                      ) : <span className="font-mono">{shortenAddress(option)}</span>}
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {error ? <p className="max-w-64 text-sm text-destructive" role="alert">{error}</p> : null}
    </div>
  );
}
