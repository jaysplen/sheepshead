import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EVENTS,
  type GameState,
  type MatchLegalMovesPayload,
  type MatchStartPayload,
} from "@sheepshead/shared";
import {
  disconnectAll,
  emit,
  makeClient,
  once,
  startTestServer,
  waitFor,
  whenConnected,
  type TestEnv,
} from "./helpers.ts";

let env: TestEnv;

beforeEach(async () => {
  env = await startTestServer({ disconnectGraceMs: 200 });
});

afterEach(async () => {
  await env.close();
});

describe("AI matches (The Shade)", () => {
  it("starts an AI match and plays to completion", async () => {
    const a = makeClient(env.url);
    await whenConnected(a);
    await emit(a, EVENTS.LOBBY_JOIN, { nickname: "Solo" });
    const start = once<MatchStartPayload>(a, EVENTS.MATCH_START);
    const initialState = once<GameState>(a, EVENTS.MATCH_STATE);
    await emit(a, EVENTS.LOBBY_PLAY_AI, { difficulty: "shade" });
    const startPayload = await start;
    expect(startPayload.opponent.nickname).toBe("TheShade");
    expect(startPayload.youAre).toBe(a.id);

    const matchId = startPayload.matchId;
    const legalBox: { value: MatchLegalMovesPayload | null } = { value: null };
    a.on(EVENTS.MATCH_LEGAL_MOVES, (p: MatchLegalMovesPayload) => {
      if (p.matchId === matchId) legalBox.value = p;
    });
    const stateBox: { value: GameState | null } = { value: null };
    a.on(EVENTS.MATCH_STATE, (s: GameState) => {
      if (s.matchId === matchId) stateBox.value = s;
    });
    stateBox.value = await initialState;

    const ended = once<{ winnerId: string; reason: string }>(a, EVENTS.MATCH_END);

    let safety = 5000;
    while (safety > 0) {
      safety -= 1;
      const s = stateBox.value;
      if (!s || !s.currentHand) {
        await new Promise((r) => setTimeout(r, 5));
        continue;
      }
      if (s.phase === "ended") break;
      const hand = s.currentHand;
      if (hand.turnPlayerId !== a.id) {
        await new Promise((r) => setTimeout(r, 20));
        continue;
      }
      if (hand.phase === "declare") {
        await emit(a, EVENTS.MATCH_DECLARE_TRUMP, { matchId, suit: "eichel" });
      } else if (hand.phase === "play") {
        const cards = legalBox.value?.cardIds ?? [];
        if (cards.length === 0) {
          await new Promise((r) => setTimeout(r, 5));
          continue;
        }
        await emit(a, EVENTS.MATCH_PLAY_CARD, { matchId, cardId: cards[0]! });
      } else {
        await new Promise((r) => setTimeout(r, 5));
      }
      await new Promise((r) => setTimeout(r, 5));
    }

    const end = await ended;
    expect(end.reason).toBe("hp");
    expect([a.id, "shade-ai"]).toContain(end.winnerId);
    await disconnectAll(a);
  }, 60_000);
});
