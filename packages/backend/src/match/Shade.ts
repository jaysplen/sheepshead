import { chooseMove } from "@sheepshead/engine";
import type { GameState } from "../shared.js";

export const SHADE_AI_ID = "shade-ai";
export const SHADE_NICKNAME = "TheShade";
export const SHADE_MIN_DELAY_MS = 600;
export const SHADE_MAX_DELAY_MS = 1200;

export interface ShadeSchedulerOptions {
  /** Override for tests; defaults to global setTimeout. */
  setTimeoutFn?: typeof setTimeout;
  /** Override for tests; defaults to global clearTimeout. */
  clearTimeoutFn?: typeof clearTimeout;
  /** Override RNG for deterministic delay (0..1). */
  rng?: () => number;
  minDelayMs?: number;
  maxDelayMs?: number;
}

export interface ShadeScheduler {
  /** Schedule a move; cancels any prior pending move for the same matchId. */
  schedule(matchId: string, state: GameState, aiId: string, dispatch: (cardId: string) => void): void;
  cancel(matchId: string): void;
  cancelAll(): void;
}

export function createShadeScheduler(opts: ShadeSchedulerOptions = {}): ShadeScheduler {
  const setT = opts.setTimeoutFn ?? setTimeout;
  const clearT = opts.clearTimeoutFn ?? clearTimeout;
  const rng = opts.rng ?? Math.random;
  const minD = opts.minDelayMs ?? SHADE_MIN_DELAY_MS;
  const maxD = opts.maxDelayMs ?? SHADE_MAX_DELAY_MS;

  const pending = new Map<string, ReturnType<typeof setTimeout>>();

  return {
    schedule(matchId, state, aiId, dispatch) {
      const existing = pending.get(matchId);
      if (existing) clearT(existing);
      const card = chooseMove(state, aiId);
      const delay = Math.floor(minD + rng() * Math.max(0, maxD - minD));
      const t = setT(() => {
        pending.delete(matchId);
        dispatch(card.id);
      }, delay);
      if (typeof t.unref === "function") t.unref();
      pending.set(matchId, t);
    },
    cancel(matchId) {
      const t = pending.get(matchId);
      if (t) {
        clearT(t);
        pending.delete(matchId);
      }
    },
    cancelAll() {
      for (const [id, t] of pending) {
        clearT(t);
        pending.delete(id);
      }
    },
  };
}
