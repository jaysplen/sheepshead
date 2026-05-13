import { describe, expect, it } from "vitest";
import { createResumeTokenSigner } from "../src/auth/resumeToken.ts";
import { createSqliteRepository } from "../src/persistence/sqlite.ts";

describe("resumeToken", () => {
  it("mints stable tokens and verifies them", () => {
    const s = createResumeTokenSigner("secret-1");
    const tok = s.mint({ matchId: "m1", playerId: "p1" });
    expect(tok).toMatch(/^[0-9a-f]{64}$/);
    expect(s.verify(tok, { matchId: "m1", playerId: "p1" })).toBe(true);
  });

  it("rejects tampered tokens", () => {
    const s = createResumeTokenSigner("secret-2");
    const tok = s.mint({ matchId: "m2", playerId: "p2" });
    expect(s.verify(tok, { matchId: "m2", playerId: "p3" })).toBe(false);
    expect(s.verify(tok.replace(/.$/, "0"), { matchId: "m2", playerId: "p2" })).toBe(false);
    expect(s.verify("not-a-token", { matchId: "m2", playerId: "p2" })).toBe(false);
  });

  it("rejects empty secret", () => {
    expect(() => createResumeTokenSigner("")).toThrow();
  });
});

describe("sqlite repository", () => {
  it("records and lists match summaries", () => {
    const repo = createSqliteRepository({ filename: ":memory:" });
    repo.recordMatch({
      matchId: "m1",
      startedAt: 1,
      endedAt: 2,
      winnerId: "p1",
      loserId: "p2",
      reason: "hp",
      hands: 1,
      rngSeed: "seed",
      players: [
        { id: "p1", nickname: "One", finalHp: 30 },
        { id: "p2", nickname: "Two", finalHp: -1 },
      ],
      trumpSuitsByHand: ["eichel"],
    });
    const rows = repo.listRecent();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.matchId).toBe("m1");
    expect(rows[0]?.trumpSuitsByHand).toEqual(["eichel"]);
    repo.close();
  });
});
