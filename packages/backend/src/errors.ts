export const ERROR_CODES = {
  E_NICK_TAKEN: "E_NICK_TAKEN",
  E_NICK_INVALID: "E_NICK_INVALID",
  E_ILLEGAL_MOVE: "E_ILLEGAL_MOVE",
  E_NOT_YOUR_TURN: "E_NOT_YOUR_TURN",
  E_MATCH_NOT_FOUND: "E_MATCH_NOT_FOUND",
  E_NOT_DECLARER: "E_NOT_DECLARER",
  E_CHALLENGE_EXPIRED: "E_CHALLENGE_EXPIRED",
  E_RATE_LIMITED: "E_RATE_LIMITED",
  E_NOT_IN_LOBBY: "E_NOT_IN_LOBBY",
  E_CHALLENGE_NOT_FOUND: "E_CHALLENGE_NOT_FOUND",
  E_BAD_PAYLOAD: "E_BAD_PAYLOAD",
  E_INTERNAL: "E_INTERNAL",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface AckError {
  ok: false;
  code: ErrorCode;
  message: string;
}

export function ackError(code: ErrorCode, message: string): AckError {
  return { ok: false, code, message };
}
