import { createHmac, timingSafeEqual } from "node:crypto";

export interface ResumeTokenParts {
  matchId: string;
  playerId: string;
}

export interface ResumeTokenSigner {
  mint(parts: ResumeTokenParts): string;
  verify(token: string, parts: ResumeTokenParts): boolean;
}

export function createResumeTokenSigner(secret: string): ResumeTokenSigner {
  if (!secret) {
    throw new Error("resumeToken: secret is required");
  }
  const enc = (parts: ResumeTokenParts): string => {
    return createHmac("sha256", secret)
      .update(`${parts.matchId}\u0000${parts.playerId}`)
      .digest("hex");
  };

  return {
    mint(parts) {
      return enc(parts);
    },
    verify(token, parts) {
      const expected = enc(parts);
      if (token.length !== expected.length) return false;
      try {
        return timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(expected, "hex"));
      } catch {
        return false;
      }
    },
  };
}
