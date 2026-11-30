import { useCallback, useEffect, useRef, useState } from "react";
import { roomErrorMessage } from "../room-service";
import { readArenaState, resolveArenaRoom } from "./arena-service";
import type { ArenaRoom, ArenaSnapshot } from "./arena-service";
import { MULTIPLIER_SCALE } from "./economy";

interface ArenaView {
  room?: ArenaRoom;
  snapshot?: ArenaSnapshot;
  estimate: bigint;
  production?: { amount: bigint };
  error: string;
}

type Refresh = (blockNumber?: bigint, resetProduction?: boolean) => void;

export function useArenaState(search: string) {
  const [view, setView] = useState<ArenaView>({ estimate: 0n, error: "" });
  const refreshRef = useRef<Refresh>(undefined);
  const refresh = useCallback<Refresh>((blockNumber, resetProduction) => {
    refreshRef.current?.(blockNumber, resetProduction);
  }, []);

  useEffect(() => {
    let active = true;
    let reading = false;
    let queued = false;
    let room: ArenaRoom | undefined;
    let snapshot: ArenaSnapshot | undefined;
    let minimumBlock: bigint | undefined;
    let resetProductionOnRead = false;
    let anchor: { elapsed: bigint; time: number } | undefined;
    let wholeRam: bigint | undefined;

    function tick() {
      if (!room || !snapshot || !anchor || document.hidden) return;
      const elapsed = anchor.elapsed + BigInt(Math.floor((performance.now() - anchor.time) / 1000));
      const estimate = snapshot.pending + snapshot.rate * elapsed / MULTIPLIER_SCALE;
      const whole = estimate / room.tokenScale;
      const amount = wholeRam !== undefined && whole > wholeRam ? whole - wholeRam : 0n;
      if (wholeRam === undefined || whole > wholeRam) wholeRam = whole;
      const production = amount > 0n ? { amount } : undefined;
      const currentRoom = room;
      const currentSnapshot = snapshot;
      setView((previous) => {
        if (previous.snapshot === currentSnapshot && previous.estimate === estimate && !previous.error) return previous;
        return { room: currentRoom, snapshot: currentSnapshot, estimate, production: production ?? previous.production, error: "" };
      });
    }

    async function read() {
      reading = true;
      try {
        room ??= await resolveArenaRoom(search);
        if (!active) return;
        const state = await readArenaState(room, minimumBlock);
        if (!active || (minimumBlock !== undefined && state.blockNumber < minimumBlock)) return;

        if (resetProductionOnRead || (snapshot && state.pending < snapshot.pending)) {
          wholeRam = state.pending / room.tokenScale;
          resetProductionOnRead = false;
        }
        if (!anchor || snapshot?.blockNumber !== state.blockNumber) {
          const age = BigInt(Math.floor(Date.now() / 1000)) - state.timestamp;
          anchor = { elapsed: age > 0n ? age : 0n, time: performance.now() };
        }
        snapshot = state;
        minimumBlock = undefined;
        if (document.hidden) {
          const currentRoom = room;
          setView((previous) => ({
            ...previous, room: currentRoom, snapshot: state, estimate: state.pending, error: "",
          }));
        } else {
          tick();
        }
      } catch (cause) {
        if (!active) return;
        anchor = undefined;
        const estimate = snapshot?.pending ?? 0n;
        const error = roomErrorMessage(cause, "Não foi possível consultar a sala.");
        setView((previous) => ({ ...previous, estimate, error }));
      } finally {
        reading = false;
        if (active && queued) {
          queued = false;
          void read();
        }
      }
    }

    function request(blockNumber?: bigint, resetProduction?: boolean) {
      if (blockNumber !== undefined) {
        if (minimumBlock === undefined || blockNumber > minimumBlock) minimumBlock = blockNumber;
        if (resetProduction) {
          resetProductionOnRead = true;
          anchor = undefined;
        }
      }
      if (reading) queued = true;
      else void read();
    }

    function onVisible() {
      if (!document.hidden) request();
    }

    refreshRef.current = request;
    request();
    document.addEventListener("visibilitychange", onVisible);
    const poll = window.setInterval(onVisible, 12_000);
    const clock = window.setInterval(tick, 1_000);
    return () => {
      active = false;
      refreshRef.current = undefined;
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, [search]);

  return { ...view, refresh };
}
