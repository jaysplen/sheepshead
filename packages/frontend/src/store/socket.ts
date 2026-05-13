import { create, type StoreApi } from "zustand";
import { io, type Socket } from "socket.io-client";
import type {
  Challenge,
  ChatMsgPayload,
  GameState,
  LobbyJoinAck,
  LobbyState,
  MatchEndPayload,
  MatchHandResolvedPayload,
  MatchStartPayload,
  Player,
  Suit,
  SystemNoticePayload
} from "@sheepshead/shared";
import { EVENTS } from "@sheepshead/shared";

import { MockSocket } from "@/store/mockSocket";

export type ConnectionStatus = "disconnected" | "connecting" | "connected";

type ClientSocket = Socket | MockSocket;

const useMock = import.meta.env.VITE_MOCK_BACKEND === "1";

function createClientSocket(onInbound: (event: string, payload: unknown) => void): ClientSocket {
  if (useMock) {
    return new MockSocket(onInbound);
  }
  const common = {
    path: "/socket.io",
    autoConnect: false,
    transports: ["websocket", "polling"]
  };
  const origin = import.meta.env.VITE_API_ORIGIN;
  return origin ? io(origin, common) : io(common);
}

function attachRealSocket(socket: Socket, onInbound: (event: string, payload: unknown) => void): void {
  const on = (ev: string) => (payload: unknown) => onInbound(ev, payload);
  socket.on(EVENTS.LOBBY_STATE, on(EVENTS.LOBBY_STATE));
  socket.on(EVENTS.LOBBY_CHALLENGE_INCOMING, on(EVENTS.LOBBY_CHALLENGE_INCOMING));
  socket.on(EVENTS.LOBBY_CHALLENGE_CANCELLED, on(EVENTS.LOBBY_CHALLENGE_CANCELLED));
  socket.on(EVENTS.MATCH_START, on(EVENTS.MATCH_START));
  socket.on(EVENTS.MATCH_STATE, on(EVENTS.MATCH_STATE));
  socket.on(EVENTS.MATCH_LEGAL_MOVES, on(EVENTS.MATCH_LEGAL_MOVES));
  socket.on(EVENTS.MATCH_TRICK_RESOLVED, on(EVENTS.MATCH_TRICK_RESOLVED));
  socket.on(EVENTS.MATCH_HAND_RESOLVED, on(EVENTS.MATCH_HAND_RESOLVED));
  socket.on(EVENTS.MATCH_END, on(EVENTS.MATCH_END));
  socket.on(EVENTS.MATCH_ERROR, on(EVENTS.MATCH_ERROR));
  socket.on(EVENTS.CHAT_MSG, on(EVENTS.CHAT_MSG));
  socket.on(EVENTS.SYSTEM_NOTICE, on(EVENTS.SYSTEM_NOTICE));
  socket.on("connect", () => {
    onInbound("connect", undefined);
  });
  socket.on("disconnect", (reason: string) => {
    onInbound("disconnect", reason);
  });
  socket.on("connect_error", (err: Error) => {
    onInbound("connect_error", err.message);
  });
}

export interface SocketStore {
  socket: ClientSocket | null;
  connectionStatus: ConnectionStatus;
  connectError: string | null;

  lobby: LobbyState | null;
  selfNickname: string | null;
  incomingChallenge: Challenge | null;

  activeMatchId: string | null;
  matchEnterTick: number;
  opponent: Player | null;
  youAre: string | null;
  game: GameState | null;
  legalCardIds: string[];
  lastHandSummary: string | null;
  notices: SystemNoticePayload[];

  chatLobby: ChatMsgPayload[];
  chatMatch: ChatMsgPayload[];

  connect: () => void;
  disconnect: () => void;
  joinLobby: (nickname: string) => Promise<LobbyJoinAck>;
  leaveLobby: () => void;
  refreshLobbyList: () => Promise<void>;
  challengeUser: (targetSocketId: string) => void;
  respondChallenge: (challengeId: string, accept: boolean) => void;
  playTheShade: () => void;
  declareTrump: (suit: Suit) => void;
  playCard: (cardId: string) => void;
  concedeMatch: () => void;
  sendChat: (scope: "lobby" | "match", text: string) => void;
  clearHandToast: () => void;
  clearIncomingChallenge: () => void;
}

function ingest(
  set: StoreApi<SocketStore>["setState"],
  get: StoreApi<SocketStore>["getState"],
  event: string,
  payload: unknown
): void {
  switch (event) {
    case "connect":
      set({ connectionStatus: "connected", connectError: null });
      return;
    case "disconnect":
      set({
        connectionStatus: "disconnected",
        lobby: null,
        game: null,
        legalCardIds: [],
        activeMatchId: null
      });
      return;
    case "connect_error":
      set({
        connectionStatus: "disconnected",
        connectError: String(payload ?? "connect_error")
      });
      return;
    case EVENTS.LOBBY_STATE:
      set({ lobby: payload as LobbyState });
      return;
    case EVENTS.LOBBY_CHALLENGE_INCOMING:
      set({ incomingChallenge: payload as Challenge });
      return;
    case EVENTS.LOBBY_CHALLENGE_CANCELLED:
      set({ incomingChallenge: null });
      return;
    case EVENTS.MATCH_START: {
      const p = payload as MatchStartPayload;
      set({
        activeMatchId: p.matchId,
        matchEnterTick: get().matchEnterTick + 1,
        opponent: p.opponent,
        youAre: p.youAre,
        lastHandSummary: null
      });
      return;
    }
    case EVENTS.MATCH_STATE:
      set({ game: payload as GameState });
      return;
    case EVENTS.MATCH_LEGAL_MOVES: {
      const p = payload as { matchId: string; cardIds: string[] };
      if (p.matchId !== get().activeMatchId) return;
      set({ legalCardIds: p.cardIds });
      return;
    }
    case EVENTS.MATCH_HAND_RESOLVED: {
      const p = payload as MatchHandResolvedPayload;
      const you = get().youAre;
      const summary = `Hand ${p.number} ends: ${p.damageDealt} damage to ${
        p.damagedPlayerId === you ? "you" : "opponent"
      }.`;
      set((s) => {
        const g = s.game;
        if (!g) return { lastHandSummary: summary };
        return {
          game: { ...g, hp: p.hp },
          lastHandSummary: summary
        };
      });
      return;
    }
    case EVENTS.MATCH_END: {
      const p = payload as MatchEndPayload;
      set((s) => ({
        legalCardIds: [],
        lastHandSummary: "Match over.",
        game: s.game ? { ...s.game, phase: "ended", winnerId: p.winnerId } : null
      }));
      return;
    }
    case EVENTS.MATCH_ERROR:
      set((s) => ({
        notices: [
          ...s.notices,
          { level: "error" as const, text: JSON.stringify(payload) }
        ]
      }));
      return;
    case EVENTS.CHAT_MSG: {
      const m = payload as ChatMsgPayload;
      if (m.scope === "lobby") {
        set((s) => ({ chatLobby: [...s.chatLobby, m].slice(-50) }));
      } else {
        set((s) => ({ chatMatch: [...s.chatMatch, m].slice(-50) }));
      }
      return;
    }
    case EVENTS.SYSTEM_NOTICE:
      set((s) => ({
        notices: [...s.notices, payload as SystemNoticePayload].slice(-20)
      }));
      return;
    default:
      return;
  }
}

export const useSocketStore = create<SocketStore>((set, get) => {
  const inbound = (event: string, payload: unknown) => {
    ingest(set, get, event, payload);
  };

  return {
    socket: null,
    connectionStatus: "disconnected",
    connectError: null,

    lobby: null,
    selfNickname: null,
    incomingChallenge: null,

    activeMatchId: null,
    matchEnterTick: 0,
    opponent: null,
    youAre: null,
    game: null,
    legalCardIds: [],
    lastHandSummary: null,
    notices: [],

    chatLobby: [],
    chatMatch: [],

    connect: () => {
      const existing = get().socket;
      if (existing) {
        existing.connect();
        return;
      }
      set(() => ({ connectionStatus: "connecting", connectError: null }));
      const socket = createClientSocket(inbound);
      if (useMock) {
        const mock = socket as MockSocket;
        mock.on("connect", () => inbound("connect", undefined));
        mock.on("disconnect", (...args: unknown[]) =>
          inbound("disconnect", typeof args[0] === "string" ? args[0] : String(args[0]))
        );
      } else {
        attachRealSocket(socket as Socket, inbound);
      }
      set({ socket });
      socket.connect();
    },

    disconnect: () => {
      get().socket?.disconnect();
      set({
        socket: null,
        connectionStatus: "disconnected",
        lobby: null,
        game: null,
        legalCardIds: []
      });
    },

    joinLobby: (nickname: string) => {
      return new Promise((resolve) => {
        const sk = get().socket;
        if (!sk) {
          resolve({ ok: false, code: "E_NO_SOCKET", message: "Not connected" });
          return;
        }
        sk.emit(EVENTS.LOBBY_JOIN, { nickname }, (ack: LobbyJoinAck) => {
          if (ack.ok) {
            set({ selfNickname: ack.you.nickname });
          }
          resolve(ack);
        });
      });
    },

    leaveLobby: () => {
      get().socket?.emit(EVENTS.LOBBY_LEAVE, {});
      set({ selfNickname: null, lobby: null });
    },

    refreshLobbyList: async () => {
      const sk = get().socket;
      if (!sk) return;
      await new Promise<void>((resolve) => {
        sk.emit(EVENTS.LOBBY_LIST, {}, () => resolve());
      });
    },

    challengeUser: (targetSocketId: string) => {
      get().socket?.emit(EVENTS.LOBBY_CHALLENGE, { targetSocketId });
    },

    respondChallenge: (challengeId: string, accept: boolean) => {
      get().socket?.emit(EVENTS.LOBBY_CHALLENGE_RESPOND, { challengeId, accept });
      set({ incomingChallenge: null });
    },

    playTheShade: () => {
      get().socket?.emit(EVENTS.LOBBY_PLAY_AI, { difficulty: "shade" });
    },

    declareTrump: (suit: Suit) => {
      const id = get().activeMatchId;
      if (!id) return;
      get().socket?.emit(EVENTS.MATCH_DECLARE_TRUMP, { matchId: id, suit });
    },

    playCard: (cardId: string) => {
      const id = get().activeMatchId;
      if (!id) return;
      if (!get().legalCardIds.includes(cardId)) return;
      get().socket?.emit(EVENTS.MATCH_PLAY_CARD, { matchId: id, cardId });
    },

    concedeMatch: () => {
      const id = get().activeMatchId;
      if (!id) return;
      get().socket?.emit(EVENTS.MATCH_CONCEDE, { matchId: id });
    },

    sendChat: (scope, text) => {
      get().socket?.emit(EVENTS.CHAT_SAY, { scope, text });
    },

    clearHandToast: () => set({ lastHandSummary: null }),

    clearIncomingChallenge: () => set({ incomingChallenge: null })
  };
});
