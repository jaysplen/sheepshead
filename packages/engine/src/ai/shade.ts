import type { Card, GameState, PlayedCard, Suit } from "../game-types.js";
import {
  evaluateTrick,
  hasTrumpInHand,
  isTrump,
  legalMoves,
  plainSuitStrength,
  strongerTrump,
  trumpStrength,
} from "../rules.js";

const SUIT_ORDER_LIST: Suit[] = ["eichel", "gras", "herz", "schellen"];

function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => a.id.localeCompare(b.id));
}

export function chooseTrump(hand: Card[]): Suit {
  let best: Suit = "eichel";
  let bestScore = -Infinity;
  for (const s of SUIT_ORDER_LIST) {
    const sc = scoreTrumpSuit(hand, s);
    if (sc > bestScore || (sc === bestScore && s.localeCompare(best) < 0)) {
      bestScore = sc;
      best = s;
    }
  }
  return best;
}

function scoreTrumpSuit(hand: Card[], s: Suit): number {
  let sumPoints = 0;
  let obers = 0;
  let unters = 0;
  let suitCards = 0;
  for (const c of hand) {
    if (c.rank === "O") obers += 1;
    if (c.rank === "U") unters += 1;
    if (c.suit === s) suitCards += 1;
    if (isTrump(c, s)) sumPoints += c.points;
  }
  return sumPoints + 5 * obers + 3 * unters + suitCards;
}

function declareCardForSuit(suit: Suit): Card {
  return {
    id: `__declare__:${suit}`,
    suit,
    rank: "7",
    points: 0,
    baseOrder: 0,
  };
}

function winnerIfPlaySecond(
  state: GameState,
  hand: NonNullable<GameState["currentHand"]>,
  card: Card,
  aiId: string,
): string | undefined {
  const trick = hand.tricks[hand.currentTrickIndex];
  if (!trick || trick.plays.length !== 1) return undefined;
  const first = trick.plays[0];
  if (!first) return undefined;
  const plays = [...trick.plays, { playerId: aiId, card }];
  return evaluateTrick({ ...trick, plays }, hand.trumpSuit).winnerId;
}

function winningPower(card: Card, led: Card, trumpSuit: Suit): number {
  if (isTrump(card, trumpSuit)) return trumpStrength(card, trumpSuit);
  if (!isTrump(led, trumpSuit)) {
    const ps = plainSuitStrength(card, led.suit, trumpSuit);
    if (ps >= 0) return ps;
  }
  return -1000 + card.points;
}

function pickWeakestAmong(cards: Card[], led: Card, trumpSuit: Suit): Card {
  const sorted = sortCards(cards);
  let best = sorted[0];
  if (!best) throw new Error("shade: empty candidate set");
  let bestPow = winningPower(best, led, trumpSuit);
  for (const c of sorted.slice(1)) {
    const p = winningPower(c, led, trumpSuit);
    if (p < bestPow || (p === bestPow && c.id.localeCompare(best.id) < 0)) {
      best = c;
      bestPow = p;
    }
  }
  return best;
}

function pickLowestPointsLex(cards: Card[]): Card {
  const sorted = sortCards(cards);
  let best = sorted[0];
  if (!best) throw new Error("shade: empty candidate set");
  for (const c of sorted.slice(1)) {
    if (c.points < best.points || (c.points === best.points && c.id.localeCompare(best.id) < 0)) {
      best = c;
    }
  }
  return best;
}

export function chooseMove(state: GameState, aiId: string): Card {
  const hand = state.currentHand;
  if (!hand) {
    return declareCardForSuit("eichel");
  }

  if (hand.phase === "declare") {
    return declareCardForSuit(chooseTrump(hand.hands[aiId] ?? []));
  }

  const moves = legalMoves(state, aiId);
  if (moves.length === 0) {
    return declareCardForSuit("eichel");
  }

  const trick = hand.tricks[hand.currentTrickIndex];
  const trumpSuit = hand.trumpSuit;
  const myHand = hand.hands[aiId] ?? [];

  if (!trick || trick.plays.length === 0) {
    const stockLeft = hand.stock.length > 0;
    if (stockLeft) {
      const sideLegal = moves.filter((c) => !isTrump(c, trumpSuit));
      if (sideLegal.length > 0) {
        return pickLowestPointsLex(sideLegal);
      }
      return pickLowestPointsLex(moves);
    }
    if (hasTrumpInHand(myHand, trumpSuit)) {
      const trumpMoves = moves.filter((c) => isTrump(c, trumpSuit));
      if (trumpMoves.length > 0) {
        return trumpMoves.reduce((a, b) => (strongerTrump(a, b, trumpSuit).id === b.id ? b : a));
      }
    }
    return pickLowestPointsLex(moves);
  }

  const ledPlay = trick.plays[0];
  if (!ledPlay) return moves[0]!;
  const led = ledPlay.card;

  const trickValue = trick.plays.reduce((s: number, p: PlayedCard) => s + p.card.points, 0);

  const winning = moves.filter((c) => winnerIfPlaySecond(state, hand, c, aiId) === aiId);

  if (winning.length > 0 && trickValue >= 4) {
    return pickWeakestAmong(winning, led, trumpSuit);
  }
  if (winning.length > 0 && trickValue < 4) {
    return pickLowestPointsLex(moves);
  }

  return pickLowestPointsLex(moves);
}
