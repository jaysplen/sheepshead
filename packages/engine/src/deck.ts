import type { Card, Rank, Suit } from "./game-types.js";
import { createRng } from "./rng.js";

const SUITS: Suit[] = ["eichel", "gras", "herz", "schellen"];
const RANKS: Rank[] = ["7", "8", "9", "U", "O", "K", "10", "A"];

function pointsForRank(rank: Rank): number {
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

function baseOrderForRank(rank: Rank): number {
  switch (rank) {
    case "7":
      return 0;
    case "8":
      return 1;
    case "9":
      return 2;
    case "K":
      return 3;
    case "10":
      return 4;
    case "A":
      return 5;
    case "U":
    case "O":
      return 0;
    default:
      return 0;
  }
}

export function createOrderedDeck(): Card[] {
  const out: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      out.push({
        id: `${suit}-${rank}`,
        suit,
        rank,
        points: pointsForRank(rank),
        baseOrder: baseOrderForRank(rank),
      });
    }
  }
  return out;
}

export function createDeck(seed: string): Card[] {
  const rng = createRng(`${seed}:deck`);
  const deck = createOrderedDeck();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(i + 1);
    const t = deck[i];
    const u = deck[j];
    if (t === undefined || u === undefined) break;
    deck[i] = u;
    deck[j] = t;
  }
  return deck;
}
