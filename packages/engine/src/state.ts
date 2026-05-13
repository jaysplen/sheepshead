import type { Card, GameState, Hand, HandResult, Player, Suit, Trick } from "./game-types.js";
import { createDeck } from "./deck.js";
import { createRng } from "./rng.js";
import { evaluateTrick, legalMoves } from "./rules.js";

function otherPlayerId(players: [Player, Player], id: string): string {
  return players[0].id === id ? players[1].id : players[0].id;
}

function initialTrick(leaderId: string): Trick {
  return { index: 0, leaderId, plays: [] };
}

export function dealHand(state: GameState, seed: string): GameState {
  if (state.phase === "ended") return state;
  if (state.currentHand !== undefined) return state;

  const handNumber = state.handHistory.length + 1;
  const rng = createRng(`${seed}:deal:${handNumber}`);
  const deck = createDeck(`${seed}:deal:${handNumber}`);

  const p0 = state.players[0].id;
  const p1 = state.players[1].id;

  let declarerId: string;
  if (handNumber === 1) {
    declarerId = rng.nextInt(2) === 0 ? p0 : p1;
  } else {
    const prev = state.handHistory[state.handHistory.length - 1];
    declarerId = prev ? otherPlayerId(state.players, prev.declarerId) : p0;
  }

  const hands: Record<string, Card[]> = {
    [p0]: deck.slice(0, 8).sort((a, b) => a.id.localeCompare(b.id)),
    [p1]: deck.slice(8, 16).sort((a, b) => a.id.localeCompare(b.id)),
  };
  const stock = deck.slice(16, 32);

  const currentHand: Hand = {
    number: handNumber,
    trumpSuit: "eichel",
    declarerId,
    hands,
    stock,
    tricks: [initialTrick(declarerId)],
    currentTrickIndex: 0,
    turnPlayerId: declarerId,
    phase: "declare",
  };

  return {
    ...state,
    phase: "playing",
    currentHand,
  };
}

function isDeclareChoice(cardId: string): boolean {
  return cardId.startsWith("__declare__:");
}

function parseDeclareSuit(cardId: string): Suit | undefined {
  const m = /^__declare__:(eichel|gras|herz|schellen)$/.exec(cardId);
  const s = m?.[1];
  if (s === "eichel" || s === "gras" || s === "herz" || s === "schellen") return s;
  return undefined;
}

function removeCardFromHand(handCards: Card[], cardId: string): Card[] | undefined {
  const idx = handCards.findIndex((c) => c.id === cardId);
  if (idx < 0) return undefined;
  return handCards.filter((_, i) => i !== idx);
}

function drawFromStock(stock: Card[], n: number): { drawn: Card[]; remaining: Card[] } {
  const drawn = stock.slice(0, n);
  const remaining = stock.slice(n);
  return { drawn, remaining };
}

function appendSorted(hand: Card[], cards: Card[]): Card[] {
  return [...hand, ...cards].sort((a, b) => a.id.localeCompare(b.id));
}

export function applyMove(state: GameState, playerId: string, cardId: string): GameState {
  const hand = state.currentHand;
  if (!hand) return state;

  if (hand.phase === "declare") {
    if (playerId !== hand.declarerId) return state;
    if (!isDeclareChoice(cardId)) return state;
    const suit = parseDeclareSuit(cardId);
    if (!suit) return state;
    const nextHand: Hand = {
      ...hand,
      trumpSuit: suit,
      phase: "play",
      tricks: [initialTrick(hand.declarerId)],
      currentTrickIndex: 0,
      turnPlayerId: hand.declarerId,
    };
    return { ...state, currentHand: nextHand };
  }

  if (hand.phase !== "play") return state;
  if (hand.turnPlayerId !== playerId) return state;

  const allowed = legalMoves(state, playerId);
  if (!allowed.some((c) => c.id === cardId)) return state;

  const myCards = hand.hands[playerId];
  if (!myCards) return state;
  const nextMine = removeCardFromHand(myCards, cardId);
  if (!nextMine) return state;

  const playedCard = myCards.find((c) => c.id === cardId);
  if (!playedCard) return state;

  const trick = hand.tricks[hand.currentTrickIndex];
  if (!trick) return state;

  const newPlays = [...trick.plays, { playerId, card: playedCard }];
  let tricks = [...hand.tricks];
  let currentTrickIndex = hand.currentTrickIndex;
  let stock = hand.stock;
  const hands: Record<string, Card[]> = { ...hand.hands, [playerId]: nextMine };
  let turnPlayerId = otherPlayerId(state.players, playerId);
  let phase: Hand["phase"] = hand.phase;

  if (newPlays.length === 1) {
    tricks[currentTrickIndex] = { ...trick, plays: newPlays };
    return {
      ...state,
      currentHand: { ...hand, hands, tricks, turnPlayerId },
    };
  }

  const evaluated = evaluateTrick({ ...trick, plays: newPlays }, hand.trumpSuit);
  tricks[currentTrickIndex] = evaluated;

  const winnerId = evaluated.winnerId;
  const loserId =
    winnerId === undefined
      ? undefined
      : winnerId === state.players[0].id
        ? state.players[1].id
        : state.players[0].id;

  if (winnerId === undefined || loserId === undefined) {
    return { ...state, currentHand: { ...hand, hands, tricks, turnPlayerId } };
  }

  let nextStock = stock;

  if (nextStock.length > 0) {
    const wFirst = drawFromStock(nextStock, 1);
    nextStock = wFirst.remaining;
    const winnerHand = hands[winnerId];
    if (winnerHand) {
      const d0 = wFirst.drawn[0];
      if (d0) hands[winnerId] = appendSorted(winnerHand, [d0]);
    }
  }
  if (nextStock.length > 0) {
    const lDraw = drawFromStock(nextStock, 1);
    nextStock = lDraw.remaining;
    const loserHand = hands[loserId];
    if (loserHand) {
      const d0 = lDraw.drawn[0];
      if (d0) hands[loserId] = appendSorted(loserHand, [d0]);
    }
  }

  const isLastTrick = hand.currentTrickIndex === 15;

  if (isLastTrick) {
    phase = "resolve";
    return {
      ...state,
      currentHand: {
        ...hand,
        hands,
        stock: nextStock,
        tricks,
        currentTrickIndex,
        turnPlayerId: winnerId,
        phase,
      },
    };
  }

  const nextIndex = hand.currentTrickIndex + 1;
  const nextTrick: Trick = { index: nextIndex, leaderId: winnerId, plays: [] };
  tricks = [...tricks, nextTrick];
  currentTrickIndex = nextIndex;

  return {
    ...state,
    currentHand: {
      ...hand,
      hands,
      stock: nextStock,
      tricks,
      currentTrickIndex,
      turnPlayerId: winnerId,
      phase: "play",
    },
  };
}

export function resolveHand(state: GameState): { state: GameState; result: HandResult } {
  const hand = state.currentHand;
  if (!hand || hand.phase !== "resolve") {
    const noop: HandResult = {
      number: 0,
      declarerId: "",
      trumpSuit: "eichel",
      pointsByPlayer: {},
      damageDealt: 0,
      damagedPlayerId: "",
    };
    return { state, result: noop };
  }

  const p0 = state.players[0].id;
  const p1 = state.players[1].id;
  const pointsByPlayer: Record<string, number> = { [p0]: 0, [p1]: 0 };

  for (const t of hand.tricks) {
    if (t.winnerId && t.pointsWon !== undefined) {
      pointsByPlayer[t.winnerId] = (pointsByPlayer[t.winnerId] ?? 0) + t.pointsWon;
    }
  }

  const pts0 = pointsByPlayer[p0] ?? 0;
  const pts1 = pointsByPlayer[p1] ?? 0;
  let damageDealt = Math.abs(pts0 - pts1);
  let damagedPlayerId: string;

  if (pts0 < pts1) {
    damagedPlayerId = p0;
  } else if (pts1 < pts0) {
    damagedPlayerId = p1;
  } else {
    damagedPlayerId = hand.declarerId;
    damageDealt = 0;
  }

  const hp = { ...state.hp };
  if (damageDealt > 0) {
    hp[damagedPlayerId] = (hp[damagedPlayerId] ?? 0) - damageDealt;
  }

  const result: HandResult = {
    number: hand.number,
    declarerId: hand.declarerId,
    trumpSuit: hand.trumpSuit,
    pointsByPlayer,
    damageDealt,
    damagedPlayerId,
  };

  let winnerId = state.winnerId;
  let phase = state.phase;
  const otherId = otherPlayerId(state.players, damagedPlayerId);
  if (damageDealt > 0 && (hp[damagedPlayerId] ?? 0) <= 0) {
    winnerId = otherId;
    phase = "ended";
  }

  const nextState: GameState = {
    ...state,
    hp,
    handHistory: [...state.handHistory, result],
    currentHand: undefined,
    winnerId,
    phase,
  };

  return { state: nextState, result };
}

export function isMatchOver(state: GameState): boolean {
  if (state.phase === "ended") return true;
  if (state.winnerId !== undefined) return true;
  const p0 = state.players[0].id;
  const p1 = state.players[1].id;
  return (state.hp[p0] ?? 0) <= 0 || (state.hp[p1] ?? 0) <= 0;
}
