import type {
  Challenge,
  GameState,
  Hand,
  HandResult,
  LobbyJoinAck,
  LobbyUser,
  LobbyState,
  MatchStartPayload,
  Player,
  Suit,
  Trick
} from "@sheepshead/shared";
import { EVENTS } from "@sheepshead/shared";

import { makeFullDeck } from "@/lib/deck";

const MOCK_SELF = "mock-self";
const MOCK_OPP = "mock-shade";
const MOCK_MATCH = "mock-match";

type InboundHandler = (...args: unknown[]) => void;

function shuffle<T>(items: T[], seedStr: string): T[] {
  const out = [...items];
  let s = 0;
  for (let i = 0; i < seedStr.length; i++) s = (s * 31 + seedStr.charCodeAt(i)) >>> 0;
  let state = s || 1;
  const rnd = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildPlayers(selfNick: string): [Player, Player] {
  const self: Player = {
    id: MOCK_SELF,
    nickname: selfNick,
    hp: 30,
    status: "in_match",
    matchId: MOCK_MATCH
  };
  const opp: Player = {
    id: MOCK_OPP,
    nickname: "The Shade",
    hp: 30,
    status: "in_match",
    matchId: MOCK_MATCH
  };
  return [self, opp];
}

function dealMicroHand(
  handNumber: number,
  declarerId: string,
  rngSeed: string,
  placeholderTrump: Suit
): Hand {
  const deck = shuffle(makeFullDeck(), `${rngSeed}-h${handNumber}`);
  const selfCards = deck.slice(0, 2);
  const oppCards = deck.slice(2, 4);
  const leader = declarerId;
  if (declarerId === MOCK_SELF) {
    return {
      number: handNumber,
      trumpSuit: placeholderTrump,
      declarerId,
      hands: { [MOCK_SELF]: selfCards, [MOCK_OPP]: oppCards },
      stock: [],
      tricks: [],
      currentTrickIndex: 0,
      turnPlayerId: declarerId,
      phase: "declare"
    };
  }
  const trick: Trick = { index: 0, leaderId: leader, plays: [] };
  return {
    number: handNumber,
    trumpSuit: placeholderTrump,
    declarerId,
    hands: { [MOCK_SELF]: selfCards, [MOCK_OPP]: oppCards },
    stock: [],
    tricks: [trick],
    currentTrickIndex: 0,
    turnPlayerId: leader,
    phase: "play"
  };
}

/**
 * Minimal socket.io surface used by the Zustand store.
 * Drives a short multi-hand mock match for dev/tests without the API.
 */
export class MockSocket {
  id = MOCK_SELF;
  connected = false;
  private readonly listeners = new Map<string, Set<InboundHandler>>();
  private nickname = "";
  private rngSeed = "mock-seed";
  private handNumber = 1;
  private declarerId = MOCK_SELF;
  private game: GameState | null = null;
  private pendingChallenge: Challenge | null = null;

  constructor(
    private readonly deliver: (event: string, payload: unknown) => void
  ) {}

  on(ev: string, fn: (...args: unknown[]) => void): this {
    let set = this.listeners.get(ev);
    if (!set) {
      set = new Set();
      this.listeners.set(ev, set);
    }
    set.add(fn as InboundHandler);
    return this;
  }

  off(ev: string, fn?: (...args: unknown[]) => void): this {
    if (!fn) {
      this.listeners.delete(ev);
      return this;
    }
    this.listeners.get(ev)?.delete(fn as InboundHandler);
    return this;
  }

  connect(): this {
    queueMicrotask(() => {
      this.connected = true;
      this.emitLocal("connect");
    });
    return this;
  }

  disconnect(): this {
    this.connected = false;
    this.game = null;
    this.emitLocal("disconnect", "io client disconnect");
    return this;
  }

  emit(ev: string, ...args: unknown[]): boolean {
    if (ev === EVENTS.LOBBY_JOIN) {
      const payload = args[0] as { nickname: string };
      const ack = args[1] as ((a: LobbyJoinAck) => void) | undefined;
      const err = this.tryJoin(payload.nickname);
      if (err) {
        ack?.(err);
        return true;
      }
      const you: LobbyUser = {
        socketId: MOCK_SELF,
        nickname: this.nickname,
        status: "idle",
        joinedAt: Date.now()
      };
      ack?.({ ok: true, you });
      this.pushLobby();
      return true;
    }

    if (ev === EVENTS.LOBBY_LEAVE) {
      this.nickname = "";
      this.pushLobby();
      return true;
    }

    if (ev === EVENTS.LOBBY_LIST) {
      const ack = args[1] as ((a: { users: LobbyUser[] }) => void) | undefined;
      ack?.({ users: this.lobbyUsers() });
      return true;
    }

    if (ev === EVENTS.LOBBY_CHALLENGE) {
      const { targetSocketId } = args[0] as { targetSocketId: string };
      if (targetSocketId === MOCK_OPP) {
        this.startMatch(this.nickname);
        return true;
      }
      const ch: Challenge = {
        id: "mock-ch",
        fromSocketId: MOCK_SELF,
        toSocketId: targetSocketId,
        expiresAt: Date.now() + 30_000
      };
      this.pendingChallenge = ch;
      this.deliver(EVENTS.LOBBY_CHALLENGE_INCOMING, ch);
      return true;
    }

    if (ev === EVENTS.LOBBY_CHALLENGE_RESPOND) {
      const { accept } = args[0] as { challengeId: string; accept: boolean };
      if (accept) {
        this.startMatch(this.nickname);
      } else {
        this.deliver(EVENTS.LOBBY_CHALLENGE_CANCELLED, {
          challengeId: "mock-ch",
          reason: "declined"
        });
      }
      this.pendingChallenge = null;
      return true;
    }

    if (ev === EVENTS.LOBBY_PLAY_AI) {
      this.startMatch(this.nickname);
      return true;
    }

    if (ev === EVENTS.MATCH_DECLARE_TRUMP) {
      const { suit } = args[0] as { matchId: string; suit: Suit };
      this.applyTrump(suit);
      return true;
    }

    if (ev === EVENTS.MATCH_PLAY_CARD) {
      const { cardId } = args[0] as { matchId: string; cardId: string };
      this.applyPlayCard(cardId);
      return true;
    }

    if (ev === EVENTS.MATCH_CONCEDE) {
      this.deliver(EVENTS.MATCH_END, {
        matchId: MOCK_MATCH,
        winnerId: MOCK_OPP,
        reason: "concede"
      });
      this.game = null;
      return true;
    }

    return true;
  }

  private tryJoin(nickname: string): LobbyJoinAck | null {
    const trimmed = nickname.trim();
    if (!/^[a-zA-Z0-9_-]{2,16}$/.test(trimmed)) {
      return { ok: false, code: "E_NICK_INVALID", message: "Invalid nickname" };
    }
    this.nickname = trimmed;
    return null;
  }

  private lobbyUsers(): LobbyUser[] {
    if (!this.nickname) return [];
    const self: LobbyUser = {
      socketId: MOCK_SELF,
      nickname: this.nickname,
      status: this.game ? "in_match" : "idle",
      joinedAt: Date.now()
    };
    const shade: LobbyUser = {
      socketId: MOCK_OPP,
      nickname: "The Shade",
      status: "idle",
      joinedAt: Date.now() - 1000
    };
    return [shade, self];
  }

  private pushLobby(): void {
    const users = this.lobbyUsers();
    const state: LobbyState = {
      users,
      outstandingChallenges: this.pendingChallenge ? [this.pendingChallenge] : []
    };
    this.deliver(EVENTS.LOBBY_STATE, state);
  }

  private emitLocal(ev: string, ...payload: unknown[]): void {
    const set = this.listeners.get(ev);
    if (!set) return;
    for (const fn of set) fn(...payload);
  }

  private startMatch(selfNick: string): void {
    this.rngSeed = `rng-${Date.now()}`;
    this.handNumber = 1;
    this.declarerId = MOCK_SELF;
    const players = buildPlayers(selfNick);
    const hand = dealMicroHand(this.handNumber, this.declarerId, this.rngSeed, "herz");
    this.game = {
      matchId: MOCK_MATCH,
      players,
      hp: { [MOCK_SELF]: 30, [MOCK_OPP]: 30 },
      currentHand: hand,
      handHistory: [],
      rngSeed: this.rngSeed,
      phase: "playing",
      createdAt: Date.now()
    };
    const start: MatchStartPayload = {
      matchId: MOCK_MATCH,
      opponent: players[1],
      youAre: MOCK_SELF,
      rngSeed: this.rngSeed,
      resumeToken: "mock-resume"
    };
    this.deliver(EVENTS.MATCH_START, start);
    this.emitMatchState();
    if (hand.phase === "play") {
      this.emitLegalMoves();
      if (hand.turnPlayerId === MOCK_OPP) {
        queueMicrotask(() => this.opponentPlay());
      }
    } else {
      this.deliver(EVENTS.MATCH_LEGAL_MOVES, { matchId: MOCK_MATCH, cardIds: [] });
    }
    queueMicrotask(() => this.pushLobby());
  }

  private redactInPlace(state: GameState): void {
    const h = state.currentHand;
    if (!h) return;
    const hidden = (h.hands[MOCK_OPP] ?? []).map((c, i) => ({
      ...c,
      id: `redacted-${i}-${c.id}`
    }));
    h.hands[MOCK_OPP] = hidden;
  }

  private currentTrick(): Trick | undefined {
    const h = this.game?.currentHand;
    if (!h) return undefined;
    return h.tricks[h.currentTrickIndex];
  }

  private emitMatchState(): void {
    if (!this.game) return;
    const outgoing = structuredClone(this.game);
    this.redactInPlace(outgoing);
    this.deliver(EVENTS.MATCH_STATE, outgoing);
  }

  private emitLegalMoves(): void {
    if (!this.game?.currentHand) return;
    const h = this.game.currentHand;
    if (h.phase !== "play") {
      this.deliver(EVENTS.MATCH_LEGAL_MOVES, { matchId: MOCK_MATCH, cardIds: [] });
      return;
    }
    const pid = h.turnPlayerId;
    const ids = (h.hands[pid] ?? []).map((c) => c.id);
    this.deliver(EVENTS.MATCH_LEGAL_MOVES, { matchId: MOCK_MATCH, cardIds: ids });
  }

  private applyTrump(suit: Suit): void {
    if (!this.game?.currentHand) return;
    const h = this.game.currentHand;
    if (h.phase !== "declare") return;
    h.trumpSuit = suit;
    h.phase = "play";
    h.turnPlayerId = h.declarerId;
    h.tricks = [{ index: 0, leaderId: h.declarerId, plays: [] }];
    h.currentTrickIndex = 0;
    this.emitMatchState();
    this.emitLegalMoves();
  }

  private applyPlayCard(cardId: string): void {
    if (!this.game?.currentHand) return;
    const h = this.game.currentHand;
    if (h.phase !== "play") return;
    const turn = h.turnPlayerId;
    const handCards = h.hands[turn] ?? [];
    const idx = handCards.findIndex((c) => c.id === cardId);
    if (idx < 0) return;
    const [played] = handCards.splice(idx, 1);
    const trick = this.currentTrick();
    if (!trick) return;
    trick.plays.push({ playerId: turn, card: played });

    if (trick.plays.length < 2) {
      h.turnPlayerId = turn === MOCK_SELF ? MOCK_OPP : MOCK_SELF;
      this.emitMatchState();
      this.emitLegalMoves();
      if (h.turnPlayerId === MOCK_OPP) {
        queueMicrotask(() => this.opponentPlay());
      }
      return;
    }

    const winnerId = MOCK_SELF;
    trick.winnerId = winnerId;
    trick.pointsWon = trick.plays.reduce((s, p) => s + p.card.points, 0);
    this.deliver(EVENTS.MATCH_TRICK_RESOLVED, { trick: structuredClone(trick) });

    const pointsP1 = trick.plays
      .filter((p) => p.playerId === MOCK_SELF)
      .reduce((s, p) => s + p.card.points, 0);
    const pointsP2 = trick.pointsWon! - pointsP1;
    const pSelf = pointsP1;
    const pOpp = pointsP2;
    const damage = Math.abs(pSelf - pOpp);
    const damagedPlayerId =
      damage === 0 ? h.declarerId : pSelf < pOpp ? MOCK_SELF : MOCK_OPP;

    const result: HandResult = {
      number: h.number,
      declarerId: h.declarerId,
      trumpSuit: h.trumpSuit,
      pointsByPlayer: { [MOCK_SELF]: pSelf, [MOCK_OPP]: pOpp },
      damageDealt: damage,
      damagedPlayerId
    };

    if (damage > 0) {
      this.game.hp[damagedPlayerId] = Math.max(0, this.game.hp[damagedPlayerId] - damage);
    }

    this.deliver(EVENTS.MATCH_HAND_RESOLVED, {
      ...result,
      hp: { ...this.game.hp }
    });

    const over =
      this.game.hp[MOCK_SELF] <= 0 ||
      this.game.hp[MOCK_OPP] <= 0 ||
      this.handNumber >= 6;

    if (over) {
      const winnerId = this.game.hp[MOCK_OPP] <= 0 ? MOCK_SELF : MOCK_OPP;
      this.game.phase = "ended";
      this.game.winnerId = winnerId;
      this.game.currentHand = undefined;
      this.game.handHistory.push(result);
      this.emitMatchState();
      this.deliver(EVENTS.MATCH_END, {
        matchId: MOCK_MATCH,
        winnerId,
        reason: "hp"
      });
      return;
    }

    this.game.handHistory.push(result);
    this.handNumber += 1;
    this.declarerId = this.declarerId === MOCK_SELF ? MOCK_OPP : MOCK_SELF;
    const nextTrump: Suit = ["eichel", "gras", "herz", "schellen"][(this.handNumber - 1) % 4] as Suit;
    this.game.currentHand = dealMicroHand(this.handNumber, this.declarerId, this.rngSeed, nextTrump);
    this.emitMatchState();
    this.emitLegalMoves();
    if (
      this.game.currentHand.phase === "play" &&
      this.game.currentHand.turnPlayerId === MOCK_OPP
    ) {
      queueMicrotask(() => this.opponentPlay());
    }
  }

  private opponentPlay(): void {
    if (!this.game?.currentHand) return;
    const h = this.game.currentHand;
    if (h.turnPlayerId !== MOCK_OPP || h.phase !== "play") return;
    const cards = h.hands[MOCK_OPP] ?? [];
    const card = cards[0];
    if (!card) return;
    this.applyPlayCard(card.id);
  }
}
