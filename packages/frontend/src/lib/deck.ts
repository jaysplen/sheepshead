import type { Card, Rank, Suit } from "@sheepshead/shared";

const SUITS: Suit[] = ["eichel", "gras", "herz", "schellen"];
const RANKS: Rank[] = ["7", "8", "9", "U", "O", "K", "10", "A"];

function rankPoints(rank: Rank): number {
  switch (rank) {
    case "A":
      return 11;
    case "10":
      return 10;
    case "K":
      return 4;
    case "O":
      return 3;
    case "U":
      return 2;
    default:
      return 0;
  }
}

function rankBaseOrder(rank: Rank): number {
  const order: Rank[] = ["7", "8", "9", "U", "O", "K", "10", "A"];
  return order.indexOf(rank);
}

export function makeCard(suit: Suit, rank: Rank): Card {
  return {
    id: `${suit}-${rank}`,
    suit,
    rank,
    points: rankPoints(rank),
    baseOrder: rankBaseOrder(rank)
  };
}

export function makeFullDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(makeCard(suit, rank));
    }
  }
  return deck;
}

export function parseCardId(id: string): Card | undefined {
  const parts = id.split("-");
  if (parts.length < 2) return undefined;
  const suit = parts[0] as Suit;
  const rank = parts.slice(1).join("-") as Rank;
  if (!SUITS.includes(suit) || !RANKS.includes(rank)) return undefined;
  return makeCard(suit, rank);
}
