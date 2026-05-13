import type { Card, GameState, Hand, PlayedCard, Suit, Trick } from "./game-types.js";

const SUIT_ORDER: Record<Suit, number> = {
  eichel: 3,
  gras: 2,
  herz: 1,
  schellen: 0,
};

export function isTrump(card: Card, trumpSuit: Suit): boolean {
  return card.rank === "O" || card.rank === "U" || card.suit === trumpSuit;
}

/** Plain (Farbe) card of a suit: not Ober/Unter; may still be trump if suit matches trump. */
export function isPlainColorCard(card: Card, trumpSuit: Suit): boolean {
  if (card.rank === "O" || card.rank === "U") return false;
  return !isTrump(card, trumpSuit);
}

export function canFollowPlainSuit(hand: Card[], ledPlainSuit: Suit, trumpSuit: Suit): boolean {
  return hand.some((c) => c.suit === ledPlainSuit && isPlainColorCard(c, trumpSuit));
}

export function hasTrumpInHand(hand: Card[], trumpSuit: Suit): boolean {
  return hand.some((c) => isTrump(c, trumpSuit));
}

/**
 * Higher value beats lower. Lexical card.id breaks ties (deterministic).
 */
export function trumpStrength(card: Card, trumpSuit: Suit): number {
  if (card.rank === "O") {
    return 300 + (SUIT_ORDER[card.suit] ?? 0);
  }
  if (card.rank === "U") {
    return 200 + (SUIT_ORDER[card.suit] ?? 0);
  }
  if (card.suit === trumpSuit) {
    return 100 + (card.baseOrder ?? 0);
  }
  return -1;
}

export function plainSuitStrength(card: Card, suit: Suit, trumpSuit: Suit): number {
  if (card.suit !== suit) return -1;
  if (isTrump(card, trumpSuit)) return -1;
  return card.baseOrder ?? 0;
}

export function strongerTrump(a: Card, b: Card, trumpSuit: Suit): Card {
  const sa = trumpStrength(a, trumpSuit);
  const sb = trumpStrength(b, trumpSuit);
  if (sa !== sb) return sa > sb ? a : b;
  return a.id < b.id ? a : b;
}

export function strongerPlainOfSuit(a: Card, b: Card, suit: Suit, trumpSuit: Suit): Card {
  const sa = plainSuitStrength(a, suit, trumpSuit);
  const sb = plainSuitStrength(b, suit, trumpSuit);
  if (sa !== sb) return sa > sb ? a : b;
  return a.id < b.id ? a : b;
}

function trickHasTrump(plays: PlayedCard[], trumpSuit: Suit): boolean {
  return plays.some((p) => isTrump(p.card, trumpSuit));
}

export function evaluateTrick(trick: Trick, trumpSuit: Suit): Trick {
  if (trick.plays.length !== 2) return { ...trick };
  const p0 = trick.plays[0];
  const p1 = trick.plays[1];
  if (!p0 || !p1) return { ...trick };

  const c0 = p0.card;
  const c1 = p1.card;
  const led = c0;

  let winnerId: string;
  if (trickHasTrump(trick.plays, trumpSuit)) {
    const t0 = isTrump(c0, trumpSuit) ? c0 : null;
    const t1 = isTrump(c1, trumpSuit) ? c1 : null;
    if (t0 && t1) {
      winnerId = strongerTrump(t0, t1, trumpSuit).id === t0.id ? p0.playerId : p1.playerId;
    } else if (t0) {
      winnerId = p0.playerId;
    } else {
      winnerId = p1.playerId;
    }
  } else {
    const ledSuit = led.suit;
    const m0 = plainSuitStrength(c0, ledSuit, trumpSuit);
    const m1 = plainSuitStrength(c1, ledSuit, trumpSuit);
    if (m0 >= 0 && m1 >= 0) {
      winnerId = strongerPlainOfSuit(c0, c1, ledSuit, trumpSuit).id === c0.id ? p0.playerId : p1.playerId;
    } else if (m0 >= 0) {
      winnerId = p0.playerId;
    } else if (m1 >= 0) {
      winnerId = p1.playerId;
    } else {
      winnerId = p0.playerId;
    }
  }

  const pointsWon = c0.points + c1.points;
  return { ...trick, winnerId, pointsWon };
}

function declareChoiceCards(): Card[] {
  const suits: Suit[] = ["eichel", "gras", "herz", "schellen"];
  return suits.map((suit) => ({
    id: `__declare__:${suit}`,
    suit,
    rank: "7" as const,
    points: 0,
    baseOrder: 0,
  }));
}

function currentTrick(hand: Hand): Trick | undefined {
  return hand.tricks[hand.currentTrickIndex];
}

export function legalMoves(state: GameState, playerId: string): Card[] {
  const hand = state.currentHand;
  if (!hand) return [];
  if (hand.phase === "declare") {
    if (playerId !== hand.declarerId) return [];
    return declareChoiceCards();
  }
  if (hand.phase !== "play") return [];
  if (hand.turnPlayerId !== playerId) return [];

  const myHand = hand.hands[playerId];
  if (!myHand) return [];

  const trumpSuit = hand.trumpSuit;
  const stockEmpty = hand.stock.length === 0;
  const trick = currentTrick(hand);
  if (!trick) return [];

  if (trick.plays.length === 0) {
    return [...myHand].sort((a, b) => a.id.localeCompare(b.id));
  }

  if (!stockEmpty) {
    return [...myHand].sort((a, b) => a.id.localeCompare(b.id));
  }

  const led = trick.plays[0]?.card;
  if (!led) return [...myHand].sort((a, b) => a.id.localeCompare(b.id));

  if (isTrump(led, trumpSuit)) {
    if (hasTrumpInHand(myHand, trumpSuit)) {
      return myHand.filter((c) => isTrump(c, trumpSuit)).sort((a, b) => a.id.localeCompare(b.id));
    }
    return [...myHand].sort((a, b) => a.id.localeCompare(b.id));
  }

  const ledPlainSuit = led.suit;
  if (canFollowPlainSuit(myHand, ledPlainSuit, trumpSuit)) {
    return myHand
      .filter((c) => c.suit === ledPlainSuit && isPlainColorCard(c, trumpSuit))
      .sort((a, b) => a.id.localeCompare(b.id));
  }
  return [...myHand].sort((a, b) => a.id.localeCompare(b.id));
}
