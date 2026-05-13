import type {
  Challenge,
  GameState,
  HandResult,
  LobbyState,
  LobbyUser,
  Player,
  Suit,
  Trick
} from "./types";

export const EVENTS = {
  LOBBY_JOIN: "lobby:join",
  LOBBY_LEAVE: "lobby:leave",
  LOBBY_LIST: "lobby:list",
  LOBBY_CHALLENGE: "lobby:challenge",
  LOBBY_CHALLENGE_RESPOND: "lobby:challenge_respond",
  LOBBY_PLAY_AI: "lobby:play_ai",
  MATCH_DECLARE_TRUMP: "match:declare_trump",
  MATCH_PLAY_CARD: "match:play_card",
  MATCH_CONCEDE: "match:concede",
  MATCH_REMATCH_REQUEST: "match:rematch_request",
  CHAT_SAY: "chat:say",
  PING: "ping",
  LOBBY_STATE: "lobby:state",
  LOBBY_CHALLENGE_INCOMING: "lobby:challenge_incoming",
  LOBBY_CHALLENGE_CANCELLED: "lobby:challenge_cancelled",
  MATCH_START: "match:start",
  MATCH_STATE: "match:state",
  MATCH_LEGAL_MOVES: "match:legal_moves",
  MATCH_TRICK_RESOLVED: "match:trick_resolved",
  MATCH_HAND_RESOLVED: "match:hand_resolved",
  MATCH_END: "match:end",
  MATCH_ERROR: "match:error",
  CHAT_MSG: "chat:msg",
  SYSTEM_NOTICE: "system:notice"
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export interface EventError {
  ok: false;
  code: string;
  message: string;
}

export interface LobbyJoinPayload {
  nickname: string;
}

export interface LobbyJoinAckOk {
  ok: true;
  you: LobbyUser;
}

export type LobbyJoinAck = LobbyJoinAckOk | EventError;

export type LobbyLeavePayload = Record<string, never>;

export type LobbyListPayload = Record<string, never>;

export interface LobbyListAck {
  users: LobbyUser[];
}

export interface LobbyChallengePayload {
  targetSocketId: string;
}

export interface LobbyChallengeRespondPayload {
  challengeId: string;
  accept: boolean;
}

export interface LobbyPlayAiPayload {
  difficulty: "shade";
}

export interface MatchDeclareTrumpPayload {
  matchId: string;
  suit: Suit;
}

export interface MatchPlayCardPayload {
  matchId: string;
  cardId: string;
}

export interface MatchConcedePayload {
  matchId: string;
}

export interface MatchRematchRequestPayload {
  matchId: string;
}

export interface ChatSayPayload {
  scope: "lobby" | "match";
  text: string;
}

export interface PingPayload {
  t: number;
}

export interface PingAck {
  t: number;
  serverT: number;
}

export interface LobbyChallengeCancelledPayload {
  challengeId: string;
  reason: string;
}

export interface MatchStartPayload {
  matchId: string;
  opponent: Player;
  youAre: string;
  rngSeed: string;
  resumeToken: string;
}

export type RedactedGameState = GameState;

export interface MatchLegalMovesPayload {
  matchId: string;
  cardIds: string[];
}

export interface MatchTrickResolvedPayload {
  trick: Trick;
}

export interface MatchHandResolvedPayload extends HandResult {
  hp: Record<string, number>;
}

export interface MatchEndPayload {
  matchId: string;
  winnerId: string;
  reason: "hp" | "concede" | "disconnect";
}

export interface MatchErrorPayload {
  matchId: string;
  code: string;
  message: string;
}

export interface ChatMsgPayload {
  from: string;
  scope: "lobby" | "match";
  text: string;
  t: number;
}

export interface SystemNoticePayload {
  level: "info" | "warn" | "error";
  text: string;
}

export interface EventPayloads {
  [EVENTS.LOBBY_JOIN]: LobbyJoinPayload;
  [EVENTS.LOBBY_LEAVE]: LobbyLeavePayload;
  [EVENTS.LOBBY_LIST]: LobbyListPayload;
  [EVENTS.LOBBY_CHALLENGE]: LobbyChallengePayload;
  [EVENTS.LOBBY_CHALLENGE_RESPOND]: LobbyChallengeRespondPayload;
  [EVENTS.LOBBY_PLAY_AI]: LobbyPlayAiPayload;
  [EVENTS.MATCH_DECLARE_TRUMP]: MatchDeclareTrumpPayload;
  [EVENTS.MATCH_PLAY_CARD]: MatchPlayCardPayload;
  [EVENTS.MATCH_CONCEDE]: MatchConcedePayload;
  [EVENTS.MATCH_REMATCH_REQUEST]: MatchRematchRequestPayload;
  [EVENTS.CHAT_SAY]: ChatSayPayload;
  [EVENTS.PING]: PingPayload;
  [EVENTS.LOBBY_STATE]: LobbyState;
  [EVENTS.LOBBY_CHALLENGE_INCOMING]: Challenge;
  [EVENTS.LOBBY_CHALLENGE_CANCELLED]: LobbyChallengeCancelledPayload;
  [EVENTS.MATCH_START]: MatchStartPayload;
  [EVENTS.MATCH_STATE]: RedactedGameState;
  [EVENTS.MATCH_LEGAL_MOVES]: MatchLegalMovesPayload;
  [EVENTS.MATCH_TRICK_RESOLVED]: MatchTrickResolvedPayload;
  [EVENTS.MATCH_HAND_RESOLVED]: MatchHandResolvedPayload;
  [EVENTS.MATCH_END]: MatchEndPayload;
  [EVENTS.MATCH_ERROR]: MatchErrorPayload;
  [EVENTS.CHAT_MSG]: ChatMsgPayload;
  [EVENTS.SYSTEM_NOTICE]: SystemNoticePayload;
}

export type PAYLOADS = EventPayloads;

export type EventPayload<E extends EventName> = EventPayloads[E];

export interface EventAcks {
  [EVENTS.LOBBY_JOIN]: LobbyJoinAck;
  [EVENTS.LOBBY_LEAVE]: void;
  [EVENTS.LOBBY_LIST]: LobbyListAck;
  [EVENTS.LOBBY_CHALLENGE]: void | EventError;
  [EVENTS.LOBBY_CHALLENGE_RESPOND]: void | EventError;
  [EVENTS.LOBBY_PLAY_AI]: void | EventError;
  [EVENTS.MATCH_DECLARE_TRUMP]: void | EventError;
  [EVENTS.MATCH_PLAY_CARD]: void | EventError;
  [EVENTS.MATCH_CONCEDE]: void | EventError;
  [EVENTS.MATCH_REMATCH_REQUEST]: void | EventError;
  [EVENTS.CHAT_SAY]: void | EventError;
  [EVENTS.PING]: PingAck;
}
