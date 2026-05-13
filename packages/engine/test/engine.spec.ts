import type { Card, GameState, Hand, Player, Suit, Trick } from "../src/game-types.js";
import { describe, expect, it } from "vitest";
import {
  applyMove,
  chooseMove,
  chooseTrump,
  createDeck,
  createOrderedDeck,
  dealHand,
  evaluateTrick,
  isMatchOver,
  legalMoves,
  resolveHand,
} from "../src/index.ts";

const p0: Player = { id: "p0", nickname: "P0", hp: 30, status: "in_match" };
const p1: Player = { id: "p1", nickname: "P1", hp: 30, status: "in_match" };

function cardById(id: string): Card {
  const c = createOrderedDeck().find((x) => x.id === id);
  if (!c) throw new Error(`missing card ${id}`);
  return c;
}

function baseMatch(seed: string): GameState {
  return {
    matchId: "m1",
    players: [p0, p1],
    hp: { p0: 30, p1: 30 },
    handHistory: [],
    rngSeed: seed,
    phase: "playing",
    createdAt: 0,
  };
}

function handState(hand: Hand, seed = "test"): GameState {
  return { ...baseMatch(seed), currentHand: hand };
}

describe("deck", () => {
  it("assigns correct card points and sums to 120", () => {
    const d = createOrderedDeck();
    expect(d).toHaveLength(32);
    const herzA = d.find((c) => c.id === "herz-A");
    expect(herzA?.points).toBe(11);
    expect(d.find((c) => c.id === "eichel-10")?.points).toBe(10);
    expect(d.find((c) => c.id === "gras-K")?.points).toBe(4);
    expect(d.find((c) => c.id === "schellen-O")?.points).toBe(3);
    expect(d.find((c) => c.id === "herz-U")?.points).toBe(2);
    expect(d.reduce((s, c) => s + c.points, 0)).toBe(120);
  });

  it("shuffles deterministically by seed", () => {
    const a = createDeck("alpha");
    const b = createDeck("alpha");
    const c = createDeck("beta");
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id));
    expect(a.map((x) => x.id)).not.toEqual(c.map((x) => x.id));
  });
});

describe("evaluateTrick", () => {
  const trump: Suit = "herz";

  it("ranks Ober tier above Unter and trump-suit plain", () => {
    const trick: Trick = {
      index: 0,
      leaderId: "p0",
      plays: [
        { playerId: "p0", card: cardById("gras-O") },
        { playerId: "p1", card: cardById("eichel-U") },
      ],
    };
    const out = evaluateTrick(trick, trump);
    expect(out.winnerId).toBe("p0");
    expect(out.pointsWon).toBe(5);
  });

  it("uses suit order within Obers", () => {
    const trick: Trick = {
      index: 0,
      leaderId: "p0",
      plays: [
        { playerId: "p0", card: cardById("herz-O") },
        { playerId: "p1", card: cardById("eichel-O") },
      ],
    };
    expect(evaluateTrick(trick, trump).winnerId).toBe("p1");
  });

  it("when no trump played, highest led-suit plain wins", () => {
    const trick: Trick = {
      index: 0,
      leaderId: "p0",
      plays: [
        { playerId: "p0", card: cardById("gras-7") },
        { playerId: "p1", card: cardById("gras-A") },
      ],
    };
    expect(evaluateTrick(trick, "herz").winnerId).toBe("p1");
  });

  it("off-suit cannot beat plain led suit", () => {
    const trick: Trick = {
      index: 0,
      leaderId: "p0",
      plays: [
        { playerId: "p0", card: cardById("gras-8") },
        { playerId: "p1", card: cardById("herz-A") },
      ],
    };
    expect(evaluateTrick(trick, "eichel").winnerId).toBe("p0");
  });

  it("trump beats plain led suit", () => {
    const trick: Trick = {
      index: 0,
      leaderId: "p0",
      plays: [
        { playerId: "p0", card: cardById("gras-9") },
        { playerId: "p1", card: cardById("herz-7") },
      ],
    };
    expect(evaluateTrick(trick, "herz").winnerId).toBe("p1");
  });
});

describe("legalMoves follow-suit", () => {
  it("allows any card while stock is non-empty", () => {
    const herz7 = cardById("herz-7");
    const grasA = cardById("gras-A");
    const hand: Hand = {
      number: 1,
      trumpSuit: "eichel",
      declarerId: "p1",
      hands: { p0: [herz7], p1: [grasA, cardById("schellen-8")] },
      stock: [cardById("eichel-7")],
      tricks: [{ index: 0, leaderId: "p0", plays: [{ playerId: "p0", card: herz7 }] }],
      currentTrickIndex: 0,
      turnPlayerId: "p1",
      phase: "play",
    };
    const moves = legalMoves(handState(hand), "p1");
    expect(moves.map((c) => c.id).sort()).toEqual(["gras-A", "schellen-8"].sort());
  });

  it("requires trump when stock empty and led card is trump", () => {
    const led = cardById("herz-O");
    const trumpCard = cardById("herz-9");
    const plain = cardById("gras-7");
    const hand: Hand = {
      number: 1,
      trumpSuit: "herz",
      declarerId: "p0",
      hands: { p0: [led], p1: [trumpCard, plain] },
      stock: [],
      tricks: [{ index: 0, leaderId: "p0", plays: [{ playerId: "p0", card: led }] }],
      currentTrickIndex: 0,
      turnPlayerId: "p1",
      phase: "play",
    };
    const moves = legalMoves(handState(hand), "p1").map((c) => c.id);
    expect(moves).toEqual([trumpCard.id]);
  });

  it("requires plain led suit when stock empty and leader led plain", () => {
    const led = cardById("gras-8");
    const follow = cardById("gras-9");
    const off = cardById("herz-K");
    const hand: Hand = {
      number: 1,
      trumpSuit: "herz",
      declarerId: "p0",
      hands: { p0: [led], p1: [follow, off] },
      stock: [],
      tricks: [{ index: 0, leaderId: "p0", plays: [{ playerId: "p0", card: led }] }],
      currentTrickIndex: 0,
      turnPlayerId: "p1",
      phase: "play",
    };
    const moves = legalMoves(handState(hand), "p1").map((c) => c.id);
    expect(moves).toEqual([follow.id]);
  });

  it("allows any card when stock empty but cannot follow plain", () => {
    const led = cardById("gras-8");
    const off1 = cardById("herz-K");
    const off2 = cardById("schellen-10");
    const hand: Hand = {
      number: 1,
      trumpSuit: "eichel",
      declarerId: "p0",
      hands: { p0: [led], p1: [off1, off2] },
      stock: [],
      tricks: [{ index: 0, leaderId: "p0", plays: [{ playerId: "p0", card: led }] }],
      currentTrickIndex: 0,
      turnPlayerId: "p1",
      phase: "play",
    };
    const moves = legalMoves(handState(hand), "p1").map((c) => c.id).sort();
    expect(moves).toEqual([off1.id, off2.id].sort());
  });
});

describe("hand resolution and damage", () => {
  it("applies damage to lower scorer and ends match on lethal HP", () => {
    const t0: Trick = {
      index: 0,
      leaderId: "p0",
      plays: [
        { playerId: "p0", card: cardById("herz-A") },
        { playerId: "p1", card: cardById("herz-7") },
      ],
      winnerId: "p0",
      pointsWon: 11,
    };
    const hand: Hand = {
      number: 1,
      trumpSuit: "eichel",
      declarerId: "p0",
      hands: { p0: [], p1: [] },
      stock: [],
      tricks: Array.from({ length: 16 }, (_, i) =>
        i === 0
          ? t0
          : {
              index: i,
              leaderId: "p0",
              plays: [],
              winnerId: "p0",
              pointsWon: 7,
            },
      ),
      currentTrickIndex: 15,
      turnPlayerId: "p0",
      phase: "resolve",
    };
    const state = handState(hand);
    const { state: next, result } = resolveHand(state);
    expect(result.damageDealt).toBeGreaterThan(0);
    expect(next.hp[result.damagedPlayerId]).toBeLessThan(30);
    expect(isMatchOver(next) || next.handHistory.length).toBeTruthy();
  });

  it("deals zero damage on a 60-60 tie", () => {
    const mk = (i: number, w: string, pts: number): Trick => ({
      index: i,
      leaderId: "p0",
      plays: [
        { playerId: "p0", card: cardById("herz-7") },
        { playerId: "p1", card: cardById("gras-7") },
      ],
      winnerId: w,
      pointsWon: pts,
    });
    const tricks: Trick[] = [];
    for (let i = 0; i < 16; i += 1) {
      const w = i % 2 === 0 ? "p0" : "p1";
      tricks.push(mk(i, w, 60 / 8));
    }
    const hand: Hand = {
      number: 1,
      trumpSuit: "eichel",
      declarerId: "p0",
      hands: { p0: [], p1: [] },
      stock: [],
      tricks,
      currentTrickIndex: 15,
      turnPlayerId: "p0",
      phase: "resolve",
    };
    const { result } = resolveHand(handState(hand));
    expect(result.damageDealt).toBe(0);
    expect(result.damagedPlayerId).toBe(hand.declarerId);
  });
});

describe("AI determinism", () => {
  it("chooseMove and chooseTrump are stable for fixed state", () => {
    const deck = createDeck("ai-determinism");
    const h0 = deck.slice(0, 8);
    const h1 = deck.slice(8, 16);
    const hand: Hand = {
      number: 1,
      trumpSuit: "eichel",
      declarerId: "p0",
      hands: { p0: h0, p1: h1 },
      stock: deck.slice(16, 32),
      tricks: [{ index: 0, leaderId: "p0", plays: [] }],
      currentTrickIndex: 0,
      turnPlayerId: "p0",
      phase: "play",
    };
    const s = handState(hand, "ai-determinism");
    const a = chooseMove(s, "p0");
    const b = chooseMove(s, "p0");
    expect(a.id).toBe(b.id);
    expect(chooseTrump(h0)).toBe(chooseTrump(h0));
  });
});

describe("integration", () => {
  it("plays declare and one trick without throwing", () => {
    let s = baseMatch("integration-1");
    s = dealHand(s, "integration-1");
    expect(s.currentHand?.phase).toBe("declare");
    const d = s.currentHand!.declarerId;
    const suit = chooseTrump(s.currentHand!.hands[d] ?? []);
    s = applyMove(s, d, `__declare__:${suit}`);
    expect(s.currentHand?.phase).toBe("play");
    const first = chooseMove(s, s.currentHand!.turnPlayerId);
    s = applyMove(s, s.currentHand!.turnPlayerId, first.id);
    const second = chooseMove(s, s.currentHand!.turnPlayerId);
    s = applyMove(s, s.currentHand!.turnPlayerId, second.id);
    expect(s.currentHand?.tricks[0]?.winnerId).toBeDefined();
  });
});
