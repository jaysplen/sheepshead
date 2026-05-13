import type { Server, Socket } from "socket.io";
import {
  EVENTS,
  type LobbyJoinPayload,
  type LobbyChallengePayload,
  type LobbyChallengeRespondPayload,
  type LobbyPlayAiPayload,
  type MatchConcedePayload,
  type MatchDeclareTrumpPayload,
  type MatchPlayCardPayload,
  type MatchRematchRequestPayload,
  type ChatSayPayload,
  type PingPayload,
} from "../shared.js";
import { ackError, ERROR_CODES, type AckError } from "../errors.js";
import { LobbyManager } from "../lobby/LobbyManager.js";
import { GameManager } from "../match/GameManager.js";
import { createRateLimiter } from "./rateLimit.js";

export interface HandlersDeps {
  io: Server;
  lobby: LobbyManager;
  game: GameManager;
}

const CHAT_MAX_LEN = 256;
const NICKNAME_BY_SOCKET = new Map<string, string>();

export function bindHandlers(deps: HandlersDeps): void {
  const { io, lobby, game } = deps;
  const limiter = createRateLimiter({
    [EVENTS.CHAT_SAY]: { windowMs: 5_000, max: 5 },
    [EVENTS.LOBBY_CHALLENGE]: { windowMs: 5_000, max: 10 },
    [EVENTS.MATCH_PLAY_CARD]: { windowMs: 1_000, max: 20 },
  });

  io.on("connection", (socket: Socket) => {
    socket.on(EVENTS.LOBBY_JOIN, (payload: unknown, ack?: (resp: unknown) => void) => {
      const p = payload as Partial<LobbyJoinPayload>;
      if (typeof p?.nickname !== "string") {
        ack?.(ackError(ERROR_CODES.E_NICK_INVALID, "nickname required"));
        return;
      }
      const res = lobby.join(socket.id, p.nickname);
      if (!res.ok) {
        ack?.({ ok: false, code: res.code, message: res.message });
        return;
      }
      NICKNAME_BY_SOCKET.set(socket.id, res.user.nickname);
      ack?.({ ok: true, you: res.user });
    });

    socket.on(EVENTS.LOBBY_LEAVE, (_payload: unknown, ack?: (resp: unknown) => void) => {
      lobby.leave(socket.id);
      NICKNAME_BY_SOCKET.delete(socket.id);
      ack?.(undefined);
    });

    socket.on(EVENTS.LOBBY_LIST, (_payload: unknown, ack?: (resp: unknown) => void) => {
      ack?.({ users: lobby.getState().users });
    });

    socket.on(EVENTS.LOBBY_CHALLENGE, (payload: unknown, ack?: (resp: unknown) => void) => {
      if (!limiter.allow(socket.id, EVENTS.LOBBY_CHALLENGE)) {
        ack?.(ackError(ERROR_CODES.E_RATE_LIMITED, "too many challenges"));
        return;
      }
      const p = payload as Partial<LobbyChallengePayload>;
      if (typeof p?.targetSocketId !== "string") {
        ack?.(ackError(ERROR_CODES.E_NOT_IN_LOBBY, "missing targetSocketId"));
        return;
      }
      const res = lobby.challenge(socket.id, p.targetSocketId);
      if (!res.ok) {
        ack?.(ackError(ERROR_CODES[res.code], res.message));
        return;
      }
      ack?.(undefined);
    });

    socket.on(
      EVENTS.LOBBY_CHALLENGE_RESPOND,
      (payload: unknown, ack?: (resp: unknown) => void) => {
        const p = payload as Partial<LobbyChallengeRespondPayload>;
        if (typeof p?.challengeId !== "string" || typeof p?.accept !== "boolean") {
          ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "bad payload"));
          return;
        }
        const res = lobby.respond(socket.id, p.challengeId, p.accept);
        if (!res.ok) {
          ack?.(ackError(ERROR_CODES[res.code], res.message));
          return;
        }
        ack?.(undefined);
        if (!res.accepted) return;
        const a = lobby.getUser(res.challenge.fromSocketId);
        const b = lobby.getUser(res.challenge.toSocketId);
        if (!a || !b) return;
        game.startPvpMatch(
          { socketId: a.socketId, nickname: a.nickname },
          { socketId: b.socketId, nickname: b.nickname },
        );
      },
    );

    socket.on(EVENTS.LOBBY_PLAY_AI, (payload: unknown, ack?: (resp: unknown) => void) => {
      const p = payload as Partial<LobbyPlayAiPayload>;
      if (p?.difficulty !== "shade") {
        ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "unsupported difficulty"));
        return;
      }
      const u = lobby.getUser(socket.id);
      if (!u) {
        ack?.(ackError(ERROR_CODES.E_NOT_IN_LOBBY, "join lobby first"));
        return;
      }
      lobby.markInMatch(socket.id);
      game.startAiMatch({ socketId: socket.id, nickname: u.nickname });
      ack?.(undefined);
    });

    socket.on(EVENTS.MATCH_DECLARE_TRUMP, (payload: unknown, ack?: (resp: unknown) => void) => {
      const p = payload as Partial<MatchDeclareTrumpPayload>;
      if (typeof p?.matchId !== "string" || typeof p?.suit !== "string") {
        ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "bad payload"));
        return;
      }
      const validSuits = ["eichel", "gras", "herz", "schellen"];
      if (!validSuits.includes(p.suit)) {
        ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "invalid suit"));
        return;
      }
      const res = game.declareTrump(socket.id, p.matchId, p.suit as MatchDeclareTrumpPayload["suit"]);
      ack?.(toAck(res));
    });

    socket.on(EVENTS.MATCH_PLAY_CARD, (payload: unknown, ack?: (resp: unknown) => void) => {
      if (!limiter.allow(socket.id, EVENTS.MATCH_PLAY_CARD)) {
        ack?.(ackError(ERROR_CODES.E_RATE_LIMITED, "too many moves"));
        return;
      }
      const p = payload as Partial<MatchPlayCardPayload>;
      if (typeof p?.matchId !== "string" || typeof p?.cardId !== "string") {
        ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "bad payload"));
        return;
      }
      const res = game.playCard(socket.id, p.matchId, p.cardId);
      ack?.(toAck(res));
    });

    socket.on(EVENTS.MATCH_CONCEDE, (payload: unknown, ack?: (resp: unknown) => void) => {
      const p = payload as Partial<MatchConcedePayload>;
      if (typeof p?.matchId !== "string") {
        ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "bad payload"));
        return;
      }
      ack?.(toAck(game.concede(socket.id, p.matchId)));
    });

    socket.on(EVENTS.MATCH_REMATCH_REQUEST, (payload: unknown, ack?: (resp: unknown) => void) => {
      const p = payload as Partial<MatchRematchRequestPayload>;
      if (typeof p?.matchId !== "string") {
        ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "bad payload"));
        return;
      }
      const res = game.rematchRequest(socket.id, p.matchId);
      if ("ok" in res && res.ok) {
        ack?.(undefined);
        return;
      }
      ack?.(res);
    });

    socket.on(EVENTS.CHAT_SAY, (payload: unknown, ack?: (resp: unknown) => void) => {
      if (!limiter.allow(socket.id, EVENTS.CHAT_SAY)) {
        ack?.(ackError(ERROR_CODES.E_RATE_LIMITED, "chat throttled"));
        return;
      }
      const p = payload as Partial<ChatSayPayload>;
      if (
        (p?.scope !== "lobby" && p?.scope !== "match") ||
        typeof p?.text !== "string"
      ) {
        ack?.(ackError(ERROR_CODES.E_BAD_PAYLOAD, "bad payload"));
        return;
      }
      const text = p.text.slice(0, CHAT_MAX_LEN);
      const nickname = NICKNAME_BY_SOCKET.get(socket.id) ?? "anon";
      const msg = { from: nickname, scope: p.scope, text, t: Date.now() };
      if (p.scope === "lobby") {
        io.emit(EVENTS.CHAT_MSG, msg);
      } else {
        // Match-scope chat: send only to opponent + self
        io.to(socket.id).emit(EVENTS.CHAT_MSG, msg);
      }
      ack?.(undefined);
    });

    socket.on(EVENTS.PING, (payload: unknown, ack?: (resp: unknown) => void) => {
      const p = payload as Partial<PingPayload>;
      const t = typeof p?.t === "number" ? p.t : 0;
      ack?.({ t, serverT: Date.now() });
    });

    socket.on("disconnect", () => {
      lobby.leave(socket.id);
      game.handleDisconnect(socket.id);
      NICKNAME_BY_SOCKET.delete(socket.id);
      limiter.reset(socket.id);
    });
  });
}

function toAck<T extends { ok: true } | AckError>(res: T): T {
  return res;
}
