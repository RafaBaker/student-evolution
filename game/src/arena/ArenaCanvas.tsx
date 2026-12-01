import { useEffect, useEffectEvent, useRef } from "react";

type ArenaGame = ReturnType<typeof import("./scene.js").createArena>;

export interface ArenaSceneState {
  roster: readonly bigint[];
  blockNumber: bigint;
  lastLevel: number;
  canMerge: boolean;
  production?: { amount: bigint };
  purchase?: { level: number; blockNumber: bigint };
}

export type MergeRequest = (level: number) => Promise<{ level: number; blockNumber: bigint } | undefined>;

let pendingDestruction: Promise<void> | undefined;

export function ArenaCanvas({
  roster, blockNumber, lastLevel, canMerge, production, purchase, onMerge, onError,
}: ArenaSceneState & { onMerge: MergeRequest; onError: (error: unknown) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const game = useRef<ArenaGame>(undefined);
  const getState = useEffectEvent(() => ({ roster, blockNumber, lastLevel, canMerge, production, purchase }));
  const requestMerge = useEffectEvent(onMerge);
  const reportError = useEffectEvent(onError);

  useEffect(() => {
    const parent = container.current;
    if (!parent) return;
    let active = true;

    // Phaser removes its canvas on the next frame. A new visit waits for that teardown.
    void Promise.all([import("./scene.js"), pendingDestruction])
      .then(([{ createArena }]) => {
        if (!active) return;
        game.current = createArena(parent, { state: getState(), onMerge: (level) => requestMerge(level) });
      })
      .catch((error: unknown) => {
        if (active) reportError(error);
      });

    return () => {
      active = false;
      if (game.current) {
        pendingDestruction = game.current.destroy();
        game.current = undefined;
      }
    };
  }, []);

  useEffect(() => {
    game.current?.update({ roster, blockNumber, lastLevel, canMerge, production, purchase });
  }, [roster, blockNumber, lastLevel, canMerge, production, purchase]);

  return <div id="game-container" ref={container} />;
}
