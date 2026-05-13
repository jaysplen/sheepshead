import { randomUUID } from "node:crypto";
import type { Challenge, LobbyState, LobbyUser } from "../shared.js";
import { ERROR_CODES } from "../errors.js";

export const NICKNAME_REGEX = /^[a-zA-Z0-9_-]{2,16}$/;
export const CHALLENGE_TTL_MS = 30_000;
export const LOBBY_BROADCAST_MIN_INTERVAL_MS = 200;

export interface LobbyManagerOptions {
  challengeTtlMs?: number;
  broadcastIntervalMs?: number;
  now?: () => number;
  onBroadcast: (state: LobbyState) => void;
  onChallengeIncoming: (toSocketId: string, challenge: Challenge) => void;
  onChallengeCancelled: (challengeId: string, reason: string) => void;
}

export type JoinResult =
  | { ok: true; user: LobbyUser }
  | { ok: false; code: typeof ERROR_CODES.E_NICK_INVALID | typeof ERROR_CODES.E_NICK_TAKEN; message: string };

export type ChallengeResult =
  | { ok: true; challenge: Challenge }
  | { ok: false; code: keyof typeof ERROR_CODES; message: string };

export type RespondResult =
  | { ok: true; accepted: boolean; challenge: Challenge }
  | { ok: false; code: keyof typeof ERROR_CODES; message: string };

export class LobbyManager {
  private readonly users = new Map<string, LobbyUser>();
  private readonly nickIndex = new Map<string, string>();
  private readonly challenges = new Map<string, Challenge>();
  private readonly challengeTimers = new Map<string, NodeJS.Timeout>();
  private readonly now: () => number;
  private readonly opts: Required<Pick<LobbyManagerOptions, "challengeTtlMs" | "broadcastIntervalMs">> & LobbyManagerOptions;

  private dirty = false;
  private lastBroadcastAt = 0;
  private broadcastTimer: NodeJS.Timeout | null = null;

  constructor(opts: LobbyManagerOptions) {
    this.now = opts.now ?? (() => Date.now());
    this.opts = {
      ...opts,
      challengeTtlMs: opts.challengeTtlMs ?? CHALLENGE_TTL_MS,
      broadcastIntervalMs: opts.broadcastIntervalMs ?? LOBBY_BROADCAST_MIN_INTERVAL_MS,
    };
  }

  getState(): LobbyState {
    return {
      users: Array.from(this.users.values()).map((u) => ({ ...u })),
      outstandingChallenges: Array.from(this.challenges.values()).map((c) => ({ ...c })),
    };
  }

  hasNickname(nickname: string): boolean {
    return this.nickIndex.has(nickname.toLowerCase());
  }

  getUser(socketId: string): LobbyUser | undefined {
    return this.users.get(socketId);
  }

  join(socketId: string, rawNickname: string): JoinResult {
    const nickname = (rawNickname ?? "").trim();
    if (!NICKNAME_REGEX.test(nickname)) {
      return {
        ok: false,
        code: ERROR_CODES.E_NICK_INVALID,
        message: "nickname must match ^[a-zA-Z0-9_-]{2,16}$",
      };
    }
    const key = nickname.toLowerCase();
    if (this.nickIndex.has(key)) {
      return {
        ok: false,
        code: ERROR_CODES.E_NICK_TAKEN,
        message: "nickname already in use",
      };
    }
    const user: LobbyUser = {
      socketId,
      nickname,
      status: "idle",
      joinedAt: this.now(),
    };
    this.users.set(socketId, user);
    this.nickIndex.set(key, socketId);
    this.scheduleBroadcast();
    return { ok: true, user };
  }

  leave(socketId: string): void {
    const u = this.users.get(socketId);
    if (!u) return;
    this.users.delete(socketId);
    this.nickIndex.delete(u.nickname.toLowerCase());
    // Cancel any outstanding challenges involving this socket
    for (const [id, c] of this.challenges) {
      if (c.fromSocketId === socketId || c.toSocketId === socketId) {
        this.cancelChallenge(id, "peer_left");
      }
    }
    this.scheduleBroadcast();
  }

  setStatus(socketId: string, status: LobbyUser["status"]): void {
    const u = this.users.get(socketId);
    if (!u) return;
    if (u.status === status) return;
    this.users.set(socketId, { ...u, status });
    this.scheduleBroadcast();
  }

  challenge(fromSocketId: string, toSocketId: string): ChallengeResult {
    const from = this.users.get(fromSocketId);
    const to = this.users.get(toSocketId);
    if (!from) {
      return { ok: false, code: "E_NOT_IN_LOBBY", message: "not in lobby" };
    }
    if (!to) {
      return { ok: false, code: "E_NOT_IN_LOBBY", message: "target not in lobby" };
    }
    if (from.socketId === to.socketId) {
      return { ok: false, code: "E_BAD_PAYLOAD", message: "cannot challenge self" };
    }
    if (from.status === "in_match" || to.status === "in_match") {
      return { ok: false, code: "E_BAD_PAYLOAD", message: "player busy" };
    }
    // Limit one outstanding challenge per challenger
    for (const c of this.challenges.values()) {
      if (c.fromSocketId === fromSocketId) {
        return { ok: false, code: "E_BAD_PAYLOAD", message: "challenge pending" };
      }
    }
    const id = randomUUID();
    const expiresAt = this.now() + this.opts.challengeTtlMs;
    const challenge: Challenge = { id, fromSocketId, toSocketId, expiresAt };
    this.challenges.set(id, challenge);
    this.setStatus(fromSocketId, "challenging");
    this.setStatus(toSocketId, "challenged");
    const t = setTimeout(() => {
      if (this.challenges.has(id)) this.cancelChallenge(id, "expired");
    }, this.opts.challengeTtlMs);
    if (typeof t.unref === "function") t.unref();
    this.challengeTimers.set(id, t);
    this.opts.onChallengeIncoming(toSocketId, challenge);
    this.scheduleBroadcast();
    return { ok: true, challenge };
  }

  respond(socketId: string, challengeId: string, accept: boolean): RespondResult {
    const c = this.challenges.get(challengeId);
    if (!c) {
      return { ok: false, code: "E_CHALLENGE_NOT_FOUND", message: "challenge not found" };
    }
    if (c.toSocketId !== socketId) {
      return { ok: false, code: "E_BAD_PAYLOAD", message: "not your challenge" };
    }
    this.clearChallengeTimer(challengeId);
    this.challenges.delete(challengeId);
    if (!accept) {
      this.setStatus(c.fromSocketId, "idle");
      this.setStatus(c.toSocketId, "idle");
      this.opts.onChallengeCancelled(challengeId, "declined");
      this.scheduleBroadcast();
      return { ok: true, accepted: false, challenge: c };
    }
    // Accepted -> both go in_match; caller (handler) will route to GameManager
    this.setStatus(c.fromSocketId, "in_match");
    this.setStatus(c.toSocketId, "in_match");
    this.scheduleBroadcast();
    return { ok: true, accepted: true, challenge: c };
  }

  cancelChallenge(id: string, reason: string): void {
    const c = this.challenges.get(id);
    if (!c) return;
    this.clearChallengeTimer(id);
    this.challenges.delete(id);
    // Restore status if not already in match
    const restore = (sid: string) => {
      const u = this.users.get(sid);
      if (u && (u.status === "challenging" || u.status === "challenged")) {
        this.users.set(sid, { ...u, status: "idle" });
      }
    };
    restore(c.fromSocketId);
    restore(c.toSocketId);
    this.opts.onChallengeCancelled(id, reason);
    this.scheduleBroadcast();
  }

  /** Mark two sockets as in-match (used by play_ai or accepted challenge). */
  markInMatch(socketId: string): void {
    this.setStatus(socketId, "in_match");
  }

  /** Force a sync broadcast (used in tests or shutdown). */
  flushBroadcast(): void {
    if (this.broadcastTimer) {
      clearTimeout(this.broadcastTimer);
      this.broadcastTimer = null;
    }
    this.lastBroadcastAt = this.now();
    this.dirty = false;
    this.opts.onBroadcast(this.getState());
  }

  dispose(): void {
    for (const id of Array.from(this.challengeTimers.keys())) {
      this.clearChallengeTimer(id);
    }
    if (this.broadcastTimer) {
      clearTimeout(this.broadcastTimer);
      this.broadcastTimer = null;
    }
  }

  private clearChallengeTimer(id: string): void {
    const t = this.challengeTimers.get(id);
    if (t) {
      clearTimeout(t);
      this.challengeTimers.delete(id);
    }
  }

  private scheduleBroadcast(): void {
    this.dirty = true;
    const elapsed = this.now() - this.lastBroadcastAt;
    if (elapsed >= this.opts.broadcastIntervalMs) {
      this.flushBroadcast();
      return;
    }
    if (this.broadcastTimer) return;
    const wait = this.opts.broadcastIntervalMs - elapsed;
    const t = setTimeout(() => {
      this.broadcastTimer = null;
      if (this.dirty) this.flushBroadcast();
    }, wait);
    if (typeof t.unref === "function") t.unref();
    this.broadcastTimer = t;
  }
}
