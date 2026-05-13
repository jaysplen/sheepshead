import { randomUUID } from "node:crypto";
import {
  applyMove,
  dealHand,
  isMatchOver,
  legalMoves,
  resolveHand,
} from "@sheepshead/engine";
import type {
  GameState,
  HandResult,
  Player,
  Suit,
  Trick,
} from "../shared.js";
import { EVENTS } from "../shared.js";
import { ackError, ERROR_CODES, type AckError } from "../errors.js";
import type { ResumeTokenSigner } from "../auth/resumeToken.js";
import type { MatchRepository } from "../persistence/sqlite.js";
import { redactState } from "./redact.js";
import { SHADE_AI_ID, SHADE_NICKNAME, type ShadeScheduler } from "./Shade.js";

export const DISCONNECT_GRACE_MS = 30_000;

export interface MatchEmitter {
  /** Emit to a single socket; missing socket is a silent no-op. */
  toSocket: (socketId: string, event: string, payload: unknown) => void;
}

export interface GameManagerOptions {
  signer: ResumeTokenSigner;
  repo: MatchRepository;
  emitter: MatchEmitter;
  shade: ShadeScheduler;
  disconnectGraceMs?: number;
  now?: () => number;
  /** Override for tests. */
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
  onMatchEnded?: (matchId: string, playerSocketIds: string[]) => void;
}

interface PlayerSlot {
  player: Player;
  socketId: string | null;
  isAi: boolean;
  resumeToken: string;
  graceTimer: ReturnType<typeof setTimeout> | null;
}

interface MatchRecord {
  matchId: string;
  state: GameState;
  slots: Map<string, PlayerSlot>;
  createdAt: number;
  rematchPending: Set<string>;
}

export class GameManager {
  private readonly matches = new Map<string, MatchRecord>();
  private readonly socketToMatch = new Map<string, string>();
  private readonly opts: Required<Omit<GameManagerOptions, "onMatchEnded">> & Pick<GameManagerOptions, "onMatchEnded">;

  constructor(opts: GameManagerOptions) {
    this.opts = {
      disconnectGraceMs: DISCONNECT_GRACE_MS,
      now: () => Date.now(),
      setTimeoutFn: setTimeout,
      clearTimeoutFn: clearTimeout,
      ...opts,
    };
  }

  /** Visible for tests. */
  getMatch(matchId: string): GameState | undefined {
    return this.matches.get(matchId)?.state;
  }

  isPlayerInMatch(socketId: string): boolean {
    return this.socketToMatch.has(socketId);
  }

  startPvpMatch(a: { socketId: string; nickname: string }, b: { socketId: string; nickname: string }): string {
    const matchId = randomUUID();
    const seed = randomUUID();
    const p0: Player = { id: a.socketId, nickname: a.nickname, hp: 30, status: "in_match", matchId };
    const p1: Player = { id: b.socketId, nickname: b.nickname, hp: 30, status: "in_match", matchId };
    const initial: GameState = {
      matchId,
      players: [p0, p1],
      hp: { [p0.id]: 30, [p1.id]: 30 },
      handHistory: [],
      rngSeed: seed,
      phase: "playing",
      createdAt: this.opts.now(),
    };
    const dealt = dealHand(initial, seed);
    const tokenA = this.opts.signer.mint({ matchId, playerId: p0.id });
    const tokenB = this.opts.signer.mint({ matchId, playerId: p1.id });
    const record: MatchRecord = {
      matchId,
      state: dealt,
      slots: new Map([
        [
          p0.id,
          { player: p0, socketId: a.socketId, isAi: false, resumeToken: tokenA, graceTimer: null },
        ],
        [
          p1.id,
          { player: p1, socketId: b.socketId, isAi: false, resumeToken: tokenB, graceTimer: null },
        ],
      ]),
      createdAt: this.opts.now(),
      rematchPending: new Set(),
    };
    this.matches.set(matchId, record);
    this.socketToMatch.set(a.socketId, matchId);
    this.socketToMatch.set(b.socketId, matchId);
    this.emitMatchStart(record);
    this.emitFullSync(record);
    this.maybeScheduleAi(record);
    return matchId;
  }

  startAiMatch(human: { socketId: string; nickname: string }): string {
    const matchId = randomUUID();
    const seed = randomUUID();
    const p0: Player = { id: human.socketId, nickname: human.nickname, hp: 30, status: "in_match", matchId };
    const p1: Player = { id: SHADE_AI_ID, nickname: SHADE_NICKNAME, hp: 30, status: "in_match", matchId };
    const initial: GameState = {
      matchId,
      players: [p0, p1],
      hp: { [p0.id]: 30, [p1.id]: 30 },
      handHistory: [],
      rngSeed: seed,
      phase: "playing",
      createdAt: this.opts.now(),
    };
    const dealt = dealHand(initial, seed);
    const tokenH = this.opts.signer.mint({ matchId, playerId: p0.id });
    const record: MatchRecord = {
      matchId,
      state: dealt,
      slots: new Map([
        [
          p0.id,
          { player: p0, socketId: human.socketId, isAi: false, resumeToken: tokenH, graceTimer: null },
        ],
        [
          p1.id,
          { player: p1, socketId: null, isAi: true, resumeToken: "", graceTimer: null },
        ],
      ]),
      createdAt: this.opts.now(),
      rematchPending: new Set(),
    };
    this.matches.set(matchId, record);
    this.socketToMatch.set(human.socketId, matchId);
    this.emitMatchStart(record);
    this.emitFullSync(record);
    this.maybeScheduleAi(record);
    return matchId;
  }

  declareTrump(socketId: string, matchId: string, suit: Suit): AckError | { ok: true } {
    const record = this.matches.get(matchId);
    if (!record) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "match not found");
    const slot = this.slotForSocket(record, socketId);
    if (!slot) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "not in this match");
    const hand = record.state.currentHand;
    if (!hand) return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "no hand in progress");
    if (hand.phase !== "declare") return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "not declare phase");
    if (slot.player.id !== hand.declarerId) return ackError(ERROR_CODES.E_NOT_DECLARER, "not declarer");

    const cardId = `__declare__:${suit}`;
    const next = applyMove(record.state, slot.player.id, cardId);
    if (next === record.state) {
      return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "engine rejected declare");
    }
    record.state = next;
    this.afterStateChange(record);
    return { ok: true };
  }

  playCard(socketId: string, matchId: string, cardId: string): AckError | { ok: true } {
    const record = this.matches.get(matchId);
    if (!record) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "match not found");
    const slot = this.slotForSocket(record, socketId);
    if (!slot) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "not in this match");
    const hand = record.state.currentHand;
    if (!hand) return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "no hand in progress");
    if (hand.phase !== "play") return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "not play phase");
    if (hand.turnPlayerId !== slot.player.id) return ackError(ERROR_CODES.E_NOT_YOUR_TURN, "not your turn");
    const allowed = legalMoves(record.state, slot.player.id);
    if (!allowed.some((c) => c.id === cardId)) {
      return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "card not legal");
    }
    return this.applyPlay(record, slot.player.id, cardId);
  }

  concede(socketId: string, matchId: string): AckError | { ok: true } {
    const record = this.matches.get(matchId);
    if (!record) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "match not found");
    const slot = this.slotForSocket(record, socketId);
    if (!slot) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "not in this match");
    this.endMatch(record, this.opponentId(record, slot.player.id), "concede");
    return { ok: true };
  }

  rematchRequest(socketId: string, matchId: string): AckError | { ok: true; ready: boolean } {
    const record = this.matches.get(matchId);
    if (!record) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "match not found");
    const slot = this.slotForSocket(record, socketId);
    if (!slot) return ackError(ERROR_CODES.E_MATCH_NOT_FOUND, "not in this match");
    if (record.state.phase !== "ended") {
      return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "match not ended");
    }
    record.rematchPending.add(slot.player.id);
    const allReady = Array.from(record.slots.values()).every(
      (s) => s.isAi || record.rematchPending.has(s.player.id),
    );
    return { ok: true, ready: allReady };
  }

  handleDisconnect(socketId: string): void {
    const matchId = this.socketToMatch.get(socketId);
    if (!matchId) return;
    const record = this.matches.get(matchId);
    if (!record) {
      this.socketToMatch.delete(socketId);
      return;
    }
    const slot = this.slotForSocket(record, socketId);
    if (!slot) return;
    slot.socketId = null;
    this.socketToMatch.delete(socketId);
    if (record.state.phase === "ended") return;
    if (slot.graceTimer) this.opts.clearTimeoutFn(slot.graceTimer);
    slot.graceTimer = this.opts.setTimeoutFn(() => {
      slot.graceTimer = null;
      const stillRecord = this.matches.get(matchId);
      if (!stillRecord) return;
      const stillSlot = stillRecord.slots.get(slot.player.id);
      if (!stillSlot || stillSlot.socketId !== null) return;
      if (stillRecord.state.phase === "ended") return;
      this.endMatch(stillRecord, this.opponentId(stillRecord, slot.player.id), "disconnect");
    }, this.opts.disconnectGraceMs);
    if (typeof slot.graceTimer.unref === "function") slot.graceTimer.unref();
  }

  /** Cancels all pending timers (test teardown). */
  dispose(): void {
    for (const record of this.matches.values()) {
      for (const slot of record.slots.values()) {
        if (slot.graceTimer) {
          this.opts.clearTimeoutFn(slot.graceTimer);
          slot.graceTimer = null;
        }
      }
    }
    this.opts.shade.cancelAll();
    this.matches.clear();
    this.socketToMatch.clear();
  }

  private applyPlay(record: MatchRecord, playerId: string, cardId: string): AckError | { ok: true } {
    const prev = record.state;
    const next = applyMove(prev, playerId, cardId);
    if (next === prev) {
      return ackError(ERROR_CODES.E_ILLEGAL_MOVE, "engine rejected move");
    }
    record.state = next;
    this.detectTrickResolution(record, prev);
    this.afterStateChange(record);
    return { ok: true };
  }

  private detectTrickResolution(record: MatchRecord, prev: GameState): void {
    const prevHand = prev.currentHand;
    const nextHand = record.state.currentHand;
    if (!prevHand || !nextHand) return;
    const prevFinished = countFinishedTricks(prevHand.tricks);
    const nextFinished = countFinishedTricks(nextHand.tricks);
    if (nextFinished <= prevFinished) return;
    // Find the latest finished trick
    const finished = nextHand.tricks.filter((t) => t.winnerId !== undefined);
    const latest = finished[finished.length - 1];
    if (!latest) return;
    for (const slot of record.slots.values()) {
      if (slot.socketId) {
        this.opts.emitter.toSocket(slot.socketId, EVENTS.MATCH_TRICK_RESOLVED, {
          trick: { ...latest } satisfies Trick,
        });
      }
    }
  }

  private afterStateChange(record: MatchRecord): void {
    // If the hand reached "resolve", resolve it and either deal next or end match.
    while (record.state.currentHand?.phase === "resolve") {
      const { state: afterResolve, result } = resolveHand(record.state);
      record.state = afterResolve;
      const hp = { ...record.state.hp };
      for (const slot of record.slots.values()) {
        if (slot.socketId) {
          this.opts.emitter.toSocket(slot.socketId, EVENTS.MATCH_HAND_RESOLVED, {
            ...(result satisfies HandResult),
            hp,
          });
        }
      }
      if (isMatchOver(record.state)) {
        const winnerId = record.state.winnerId ?? this.fallbackWinner(record);
        this.endMatch(record, winnerId, "hp");
        return;
      }
      // Deal next hand
      const dealt = dealHand(record.state, record.state.rngSeed);
      record.state = dealt;
    }
    this.emitFullSync(record);
    this.maybeScheduleAi(record);
  }

  private fallbackWinner(record: MatchRecord): string {
    const [first] = Array.from(record.slots.values());
    return first?.player.id ?? "";
  }

  private emitMatchStart(record: MatchRecord): void {
    for (const slot of record.slots.values()) {
      if (!slot.socketId) continue;
      const opp = this.opponentSlot(record, slot.player.id);
      const payload = {
        matchId: record.matchId,
        opponent: opp ? { ...opp.player } : { ...slot.player },
        youAre: slot.player.id,
        rngSeed: record.state.rngSeed,
        resumeToken: slot.resumeToken,
      };
      this.opts.emitter.toSocket(slot.socketId, EVENTS.MATCH_START, payload);
    }
  }

  private emitFullSync(record: MatchRecord): void {
    for (const slot of record.slots.values()) {
      if (!slot.socketId) continue;
      const view = redactState(record.state, slot.player.id);
      this.opts.emitter.toSocket(slot.socketId, EVENTS.MATCH_STATE, view);
      const moves = legalMoves(record.state, slot.player.id);
      if (moves.length > 0) {
        this.opts.emitter.toSocket(slot.socketId, EVENTS.MATCH_LEGAL_MOVES, {
          matchId: record.matchId,
          cardIds: moves.map((c) => c.id),
        });
      }
    }
  }

  private maybeScheduleAi(record: MatchRecord): void {
    if (record.state.phase === "ended") return;
    const hand = record.state.currentHand;
    if (!hand) return;
    const turnId = hand.turnPlayerId;
    const slot = record.slots.get(turnId);
    if (!slot || !slot.isAi) return;
    this.opts.shade.schedule(record.matchId, record.state, turnId, (cardId) => {
      const stillRecord = this.matches.get(record.matchId);
      if (!stillRecord || stillRecord.state.phase === "ended") return;
      const stillHand = stillRecord.state.currentHand;
      if (!stillHand) return;
      if (stillHand.phase === "declare") {
        // Engine's chooseMove returns the declare card; treat as decision
        const m = /^__declare__:(eichel|gras|herz|schellen)$/.exec(cardId);
        const suit = m?.[1] as Suit | undefined;
        if (!suit) return;
        this.declareForAi(stillRecord, turnId, suit);
        return;
      }
      this.applyPlay(stillRecord, turnId, cardId);
    });
  }

  private declareForAi(record: MatchRecord, aiId: string, suit: Suit): void {
    const next = applyMove(record.state, aiId, `__declare__:${suit}`);
    if (next === record.state) return;
    record.state = next;
    this.afterStateChange(record);
  }

  private endMatch(record: MatchRecord, winnerId: string, reason: "hp" | "concede" | "disconnect"): void {
    record.state = { ...record.state, phase: "ended", winnerId };
    for (const slot of record.slots.values()) {
      if (slot.graceTimer) {
        this.opts.clearTimeoutFn(slot.graceTimer);
        slot.graceTimer = null;
      }
    }
    this.opts.shade.cancel(record.matchId);
    const payload = { matchId: record.matchId, winnerId, reason };
    const socketIds: string[] = [];
    for (const slot of record.slots.values()) {
      if (slot.socketId) {
        this.opts.emitter.toSocket(slot.socketId, EVENTS.MATCH_END, payload);
        socketIds.push(slot.socketId);
      }
    }
    this.persistMatch(record, winnerId, reason);
    // Free socket -> match mapping but keep the record briefly for rematch acks
    for (const slot of record.slots.values()) {
      if (slot.socketId) this.socketToMatch.delete(slot.socketId);
    }
    this.matches.delete(record.matchId);
    this.opts.onMatchEnded?.(record.matchId, socketIds);
  }

  private persistMatch(record: MatchRecord, winnerId: string, reason: "hp" | "concede" | "disconnect"): void {
    try {
      const players = Array.from(record.slots.values()).map((s) => ({
        id: s.player.id,
        nickname: s.player.nickname,
        finalHp: record.state.hp[s.player.id] ?? 0,
      }));
      const loserId = players.find((p) => p.id !== winnerId)?.id ?? "";
      this.opts.repo.recordMatch({
        matchId: record.matchId,
        startedAt: record.createdAt,
        endedAt: this.opts.now(),
        winnerId,
        loserId,
        reason,
        hands: record.state.handHistory.length,
        rngSeed: record.state.rngSeed,
        players,
        trumpSuitsByHand: record.state.handHistory.map((h) => h.trumpSuit),
      });
    } catch (err) {
      // Persistence failure must not crash the gateway
      // eslint-disable-next-line no-console
      console.error("recordMatch failed", err);
    }
  }

  private slotForSocket(record: MatchRecord, socketId: string): PlayerSlot | undefined {
    for (const slot of record.slots.values()) {
      if (slot.socketId === socketId) return slot;
    }
    return undefined;
  }

  private opponentSlot(record: MatchRecord, playerId: string): PlayerSlot | undefined {
    for (const slot of record.slots.values()) {
      if (slot.player.id !== playerId) return slot;
    }
    return undefined;
  }

  private opponentId(record: MatchRecord, playerId: string): string {
    return this.opponentSlot(record, playerId)?.player.id ?? "";
  }
}

function countFinishedTricks(tricks: Trick[]): number {
  let n = 0;
  for (const t of tricks) {
    if (t.winnerId !== undefined) n += 1;
  }
  return n;
}
