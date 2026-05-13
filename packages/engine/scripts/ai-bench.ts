import type { GameState } from "@sheepshead/shared";
import {
  applyMove,
  chooseMove,
  dealHand,
  isMatchOver,
  resolveHand,
} from "../src/index.ts";

function baseState(rngSeed: string): GameState {
  return {
    matchId: "bench",
    players: [
      { id: "a", nickname: "A", hp: 30, status: "in_match" },
      { id: "b", nickname: "B", hp: 30, status: "in_match" },
    ],
    hp: { a: 30, b: 30 },
    handHistory: [],
    rngSeed,
    phase: "playing",
    createdAt: 0,
  };
}

function playOneMatch(seed: string): void {
  let state = baseState(seed);
  let guard = 0;
  const maxSteps = 250_000;
  while (!isMatchOver(state) && guard < maxSteps) {
    guard += 1;
    if (!state.currentHand) {
      state = dealHand(state, `${seed}-h${state.handHistory.length}`);
      continue;
    }
    const h = state.currentHand;
    if (h.phase === "resolve") {
      state = resolveHand(state).state;
      continue;
    }
    const pid = h.turnPlayerId;
    const card = chooseMove(state, pid);
    state = applyMove(state, pid, card.id);
  }
  if (!isMatchOver(state)) {
    throw new Error(`bench: match did not terminate seed=${seed} steps=${guard}`);
  }
}

const n = 1000;
for (let i = 0; i < n; i += 1) {
  playOneMatch(`bench-seed-${i}`);
}
console.log(`bench: completed ${n} AI-vs-AI matches`);
