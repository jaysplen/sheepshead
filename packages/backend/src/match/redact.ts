import type { Card, GameState, Hand } from "../shared.js";

const HIDDEN_CARD: Card = {
  id: "hidden",
  suit: "eichel",
  rank: "7",
  points: 0,
  baseOrder: 0,
};

function hiddenArray(n: number): Card[] {
  return Array.from({ length: n }, () => ({ ...HIDDEN_CARD }));
}

/**
 * Redacts a GameState for a given recipient: the recipient's own hand is preserved,
 * the opponent's hand is replaced with HIDDEN cards of matching length, and the stock
 * is also replaced with HIDDEN cards so it conveys only its remaining size.
 */
export function redactState(state: GameState, recipientId: string): GameState {
  const hand = state.currentHand;
  if (!hand) return state;
  const hands: Record<string, Card[]> = {};
  for (const [pid, cards] of Object.entries(hand.hands)) {
    hands[pid] = pid === recipientId ? cards : hiddenArray(cards.length);
  }
  const redactedHand: Hand = {
    ...hand,
    hands,
    stock: hiddenArray(hand.stock.length),
  };
  return { ...state, currentHand: redactedHand };
}
