import { useEffect, useRef } from "react";

export interface ArenaCounts {
  student: number;
  intern: number;
  senior: number;
  tokens: number;
}

export interface ArenaEvents {
  onCounts: (counts: ArenaCounts) => void;
  onCountdown: (seconds: number | null) => void;
  onCollect: (amount: number) => void;
  onEvolution: (message: string) => void;
  onReady: (spawnStudent: () => void) => void;
}

let pendingDestruction: Promise<void> | undefined;

export function ArenaCanvas({ events, onError }: { events: ArenaEvents; onError: (error: unknown) => void }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parent = container.current;
    if (!parent) return;

    let active = true;
    let game: ReturnType<typeof import("./scene.js").createArena> | undefined;

    // Phaser removes its canvas on the next frame. A new visit waits for that teardown.
    void Promise.all([import("./scene.js"), pendingDestruction])
      .then(([{ createArena }]) => {
        if (!active) return;
        game = createArena(parent, {
          onCounts: (counts) => { if (active) events.onCounts(counts); },
          onCountdown: (seconds) => { if (active) events.onCountdown(seconds); },
          onCollect: (amount) => { if (active) events.onCollect(amount); },
          onEvolution: (message) => { if (active) events.onEvolution(message); },
          onReady: (spawnStudent) => { if (active) events.onReady(spawnStudent); },
        });
      })
      .catch((error: unknown) => {
        if (active) onError(error);
      });

    return () => {
      active = false;
      if (game) pendingDestruction = game.destroy();
    };
  }, [events, onError]);

  return <div id="game-container" ref={container} />;
}
