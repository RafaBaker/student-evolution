import { useEffect, useState } from "react";
import { roomErrorMessage } from "../room-service";

export function useAdminRead<T>(read: (blockNumber?: bigint) => Promise<T>, blockNumber?: bigint) {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    read: typeof read;
    blockNumber?: bigint;
    attempt: number;
    value?: T;
    error?: string;
  }>();

  useEffect(() => {
    let active = true;
    void read(blockNumber).then((value) => {
      if (active) setSnapshot({ read, blockNumber, attempt, value });
    }, (error) => {
      if (active) setSnapshot({ read, blockNumber, attempt, error: roomErrorMessage(error, "Não foi possível consultar a rede.") });
    });
    return () => { active = false; };
  }, [read, blockNumber, attempt]);

  const current = snapshot?.read === read && snapshot.blockNumber === blockNumber && snapshot.attempt === attempt
    ? snapshot : undefined;
  return {
    value: current?.value,
    error: current?.error,
    retry() { setAttempt((previous) => previous + 1); },
  };
}
