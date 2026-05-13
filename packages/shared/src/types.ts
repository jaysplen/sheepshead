export type Suit = "eichel" | "gras" | "herz" | "schellen";

export type Rank = "7" | "8" | "9" | "U" | "O" | "K" | "10" | "A";

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  points: number;
  baseOrder: number;
}

export interface Player {
  id: string;
  nickname: string;
  hp: number;
  status: "idle" | "in_lobby" | "challenging" | "in_match" | "disconnected";
  matchId?: string;
}

export interface PlayedCard {
  playerId: string;
  card: Card;
}

export interface Trick {
  index: number;
  leaderId: string;
  plays: PlayedCard[];
  winnerId?: string;
  pointsWon?: number;
}

export interface Hand {
  number: number;
  trumpSuit: Suit;
  declarerId: string;
  hands: Record<string, Card[]>;
  stock: Card[];
  tricks: Trick[];
  currentTrickIndex: number;
  turnPlayerId: string;
  phase: "deal" | "declare" | "play" | "resolve";
}

export interface HandResult {
  number: number;
  declarerId: string;
  trumpSuit: Suit;
  pointsByPlayer: Record<string, number>;
  damageDealt: number;
  damagedPlayerId: string;
}

export interface GameState {
  matchId: string;
  players: [Player, Player];
  hp: Record<string, number>;
  currentHand?: Hand;
  handHistory: HandResult[];
  rngSeed: string;
  phase: "waiting" | "playing" | "ended";
  winnerId?: string;
  createdAt: number;
}

export interface LobbyUser {
  socketId: string;
  nickname: string;
  status: "idle" | "challenging" | "challenged" | "in_match";
  joinedAt: number;
}

export interface Challenge {
  id: string;
  fromSocketId: string;
  toSocketId: string;
  expiresAt: number;
}

export interface LobbyState {
  users: LobbyUser[];
  outstandingChallenges: Challenge[];
}
