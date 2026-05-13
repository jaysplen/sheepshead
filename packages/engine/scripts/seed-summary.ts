import type { GameState, HandResult, Suit } from "@sheepshead/shared";
import { applyMove, chooseMove, dealHand, isMatchOver, resolveHand } from "../src/index.ts";

function baseState(rngSeed: string): GameState {
  return {
    matchId: "seed",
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

function playOneMatch(seed: string): { hands: number; damageSum: number; declarerWon: boolean; trumpSuits: Suit[] } {
  let state = baseState(seed);
  let hands = 0;
  let damageSum = 0;
  const trumpSuits: Suit[] = [];
  let guard = 0;
  const maxSteps = 250_000;
  while (!isMatchOver(state) && guard < maxSteps) {
    guard += 1;
    if (!state.currentHand) {
      state = dealHand(state, `${seed}-h${state.handHistory.length}`);
      hands += 1;
      continue;
    }
    const h = state.currentHand;
    if (h.phase === "resolve") {
      const { state: next, result } = resolveHand(state);
      state = next;
      damageSum += result.damageDealt;
      trumpSuits.push(result.trumpSuit);
      continue;
    }
    const pid = h.turnPlayerId;
    const card = chooseMove(state, pid);
    state = applyMove(state, pid, card.id);
  }
  if (!isMatchOver(state)) {
    throw new Error(`seed-summary: match did not terminate seed=${seed} steps=${guard}`);
  }
  const winnerId = state.winnerId ?? "";
  const lastHand = state.handHistory[state.handHistory.length - 1] as HandResult | undefined;
  const declarerWon = Boolean(lastHand && lastHand.declarerId === winnerId);
  return { hands, damageSum, declarerWon, trumpSuits };
}

const n = Number(process.env.MATCHES ?? "1000");
let totalHands = 0;
let totalDamage = 0;
let declarerWins = 0;
const trumpCounts: Record<string, number> = { eichel: 0, gras: 0, herz: 0, schellen: 0 };

for (let i = 0; i < n; i += 1) {
  const seed = `seed-${i}`;
  const r = playOneMatch(seed);
  totalHands += r.hands;
  totalDamage += r.damageSum;
  if (r.declarerWon) declarerWins += 1;
  for (const s of r.trumpSuits) {
    trumpCounts[s] = (trumpCounts[s] ?? 0) + 1;
  }
}

const summary = {
  n_matches: n,
  avg_hands: totalHands / n,
  avg_damage_per_hand: totalDamage / Math.max(1, totalHands),
  win_rate_by_declarer: declarerWins / n,
  win_rate_by_trump_suit: Object.fromEntries(
    Object.entries(trumpCounts).map(([k, v]) => [k, v / Math.max(1, totalHands)])
  ),
};

console.log(JSON.stringify(summary, null, 0));
