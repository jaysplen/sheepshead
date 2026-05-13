import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EVENTS,
  type Card,
  type Challenge,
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
  env = await startTestServer({ disconnectGraceMs: 150 });
});

afterEach(async () => {
  await env.close();
});

async function startPvp(): Promise<{
  a: ReturnType<typeof makeClient>;
  b: ReturnType<typeof makeClient>;
  startA: MatchStartPayload;
  startB: MatchStartPayload;
  stateA: GameState;
  stateB: GameState;
}> {
  const a = makeClient(env.url);
  const b = makeClient(env.url);
  await Promise.all([whenConnected(a), whenConnected(b)]);
  await emit(a, EVENTS.LOBBY_JOIN, { nickname: "Hero" });
  await emit(b, EVENTS.LOBBY_JOIN, { nickname: "Foe" });
  const startA = once<MatchStartPayload>(a, EVENTS.MATCH_START);
  const startB = once<MatchStartPayload>(b, EVENTS.MATCH_START);
  const stateA = once<GameState>(a, EVENTS.MATCH_STATE);
  const stateB = once<GameState>(b, EVENTS.MATCH_STATE);
  const incoming = waitFor<Challenge>(b, EVENTS.LOBBY_CHALLENGE_INCOMING, () => true);
  await emit(a, EVENTS.LOBBY_CHALLENGE, { targetSocketId: b.id });
  const ch = await incoming;
  await emit(b, EVENTS.LOBBY_CHALLENGE_RESPOND, { challengeId: ch.id, accept: true });
  return { a, b, startA: await startA, startB: await startB, stateA: await stateA, stateB: await stateB };
}

describe("match:start (PvP)", () => {
  it("starts a match with opposing youAre ids and a stable seed", async () => {
    const { a, b, startA, startB } = await startPvp();
    expect(startA.matchId).toBe(startB.matchId);
    expect(startA.youAre).toBe(a.id);
    expect(startB.youAre).toBe(b.id);
    expect(startA.rngSeed).toBe(startB.rngSeed);
    expect(startA.resumeToken.length).toBeGreaterThan(0);
    await disconnectAll(a, b);
  });

  it("emits redacted state — opponent hand contents are hidden", async () => {
    const { a, b, stateA } = await startPvp();
    const own = stateA.currentHand!.hands[a.id];
    const opp = stateA.currentHand!.hands[b.id];
    expect(own).toBeDefined();
    expect(opp).toBeDefined();
    expect(own!.length).toBe(8);
    expect(opp!.length).toBe(8);
    expect(opp!.every((c: Card) => c.id === "hidden")).toBe(true);
    expect(own!.every((c: Card) => c.id !== "hidden")).toBe(true);
    expect(stateA.currentHand!.stock.every((c: Card) => c.id === "hidden")).toBe(true);
    await disconnectAll(a, b);
  });
});

describe("match:declare_trump → play_card", () => {
  it("plays a full match to match:end through legal moves", async () => {
    const { a, b, startA, stateA: initialStateA, stateB: initialStateB } = await startPvp();
    const matchId = startA.matchId;

    const wireListener = (
      sock: ReturnType<typeof makeClient>,
      who: string,
    ): { last: MatchLegalMovesPayload | null } => {
      const slot = { last: null as MatchLegalMovesPayload | null };
      sock.on(EVENTS.MATCH_LEGAL_MOVES, (p: MatchLegalMovesPayload) => {
        if (p.matchId === matchId) slot.last = p;
      });
      return slot;
    };

    const legalA = wireListener(a, "a");
    const legalB = wireListener(b, "b");

    const stateBoxA = { value: null as GameState | null };
    const stateBoxB = { value: null as GameState | null };
    a.on(EVENTS.MATCH_STATE, (s: GameState) => {
      if (s.matchId === matchId) stateBoxA.value = s;
    });
    b.on(EVENTS.MATCH_STATE, (s: GameState) => {
      if (s.matchId === matchId) stateBoxB.value = s;
    });

    stateBoxA.value = initialStateA;
    stateBoxB.value = initialStateB;

    const matchEndPromise = once<{ matchId: string; winnerId: string; reason: string }>(a, EVENTS.MATCH_END);

    let safety = 5000;
    while (safety > 0) {
      safety -= 1;
      const s = stateBoxA.value ?? stateBoxB.value;
      if (!s || !s.currentHand) {
        await new Promise((r) => setTimeout(r, 5));
        continue;
      }
      if (s.phase === "ended") break;
      const hand = s.currentHand;
      // Determine whose turn
      const turn = hand.turnPlayerId;
      if (hand.phase === "declare") {
        // Declarer picks a trump
        const sock = turn === a.id ? a : b;
        await emit(sock, EVENTS.MATCH_DECLARE_TRUMP, { matchId, suit: "eichel" });
      } else if (hand.phase === "play") {
        const sock = turn === a.id ? a : b;
        const legal = (turn === a.id ? legalA.last : legalB.last)?.cardIds ?? [];
        if (legal.length === 0) {
          await new Promise((r) => setTimeout(r, 5));
          continue;
        }
        await emit(sock, EVENTS.MATCH_PLAY_CARD, { matchId, cardId: legal[0]! });
      } else {
        await new Promise((r) => setTimeout(r, 5));
      }
      await new Promise((r) => setTimeout(r, 2));
    }

    const end = await matchEndPromise;
    expect(end.matchId).toBe(matchId);
    expect([a.id, b.id]).toContain(end.winnerId);
    await disconnectAll(a, b);
  }, 30_000);
});

describe("match:concede", () => {
  it("ends the match with reason 'concede' and the opponent as winner", async () => {
    const { a, b, startA } = await startPvp();
    const endA = once<{ winnerId: string; reason: string }>(a, EVENTS.MATCH_END);
    const endB = once<{ winnerId: string; reason: string }>(b, EVENTS.MATCH_END);
    await emit(a, EVENTS.MATCH_CONCEDE, { matchId: startA.matchId });
    const [resA, resB] = await Promise.all([endA, endB]);
    expect(resA.reason).toBe("concede");
    expect(resA.winnerId).toBe(b.id);
    expect(resB.winnerId).toBe(b.id);
    await disconnectAll(a, b);
  });
});

describe("disconnect grace", () => {
  it("ends the match with reason 'disconnect' once the grace expires", async () => {
    const { a, b, startA } = await startPvp();
    const end = once<{ winnerId: string; reason: string }>(b, EVENTS.MATCH_END);
    a.disconnect();
    const e = await end;
    expect(e.reason).toBe("disconnect");
    expect(e.winnerId).toBe(b.id);
    await disconnectAll(b);
  });
});

describe("match:play_card validation", () => {
  it("rejects illegal moves before declare with E_ILLEGAL_MOVE", async () => {
    const { a, b, startA } = await startPvp();
    const ack = await emit<{ matchId: string; cardId: string }, { ok?: boolean; code?: string }>(
      a,
      EVENTS.MATCH_PLAY_CARD,
      { matchId: startA.matchId, cardId: "eichel-A" },
    );
    expect(ack.ok).toBeFalsy();
    expect(ack.code).toBe("E_ILLEGAL_MOVE");
    await disconnectAll(a, b);
  });

  it("rejects play in an unknown match", async () => {
    const { a, b } = await startPvp();
    const ack = await emit<{ matchId: string; cardId: string }, { ok?: boolean; code?: string }>(
      a,
      EVENTS.MATCH_PLAY_CARD,
      { matchId: "no-such-match", cardId: "eichel-A" },
    );
    expect(ack.code).toBe("E_MATCH_NOT_FOUND");
    await disconnectAll(a, b);
  });
});
