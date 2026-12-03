import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

interface InputGroupCopyButtonProps {
  value: string;
  label: string;
}

export function InputGroupCopyButton({ value, label }: InputGroupCopyButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("error");
    }
  }

  return (
    <>
      <InputGroup>
        <InputGroupInput ref={input} aria-label={label} title={value} readOnly value={value} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            aria-label="Copiar para a área de transferência"
            title="Copiar"
            onClick={copy}
            size="icon-xs"
          >
            {status === "copied" ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <p role="status" className={status === "error" ? "mt-1 text-sm text-destructive" : "sr-only"}>
        {status === "copied" ? "Copiado para a área de transferência." : null}
        {status === "error" ? "Copie o valor selecionado manualmente." : null}
      </p>
    </>
  );
}
