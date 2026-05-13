import { describe, expect, it } from "vitest";
import { LobbyManager } from "../src/lobby/LobbyManager.ts";

function harness() {
  const broadcasts: unknown[] = [];
  const incoming: unknown[] = [];
  const cancelled: unknown[] = [];
  let t = 1_000;
  const mgr = new LobbyManager({
    challengeTtlMs: 30,
    broadcastIntervalMs: 0,
    now: () => t,
    onBroadcast: (s) => broadcasts.push(s),
    onChallengeIncoming: (sid, c) => incoming.push({ sid, c }),
    onChallengeCancelled: (id, reason) => cancelled.push({ id, reason }),
  });
  return {
    mgr,
    broadcasts,
    incoming,
    cancelled,
    advance(ms: number) {
      t += ms;
    },
  };
}

describe("LobbyManager", () => {
  it("validates nickname regex and rejects collisions case-insensitively", () => {
    const { mgr } = harness();
    expect(mgr.join("s1", "ab").ok).toBe(true);
    expect(mgr.join("s2", "AB").ok).toBe(false);
    expect(mgr.join("s3", "  toolongtolongtoolong  ").ok).toBe(false);
    expect(mgr.join("s4", "abc!").ok).toBe(false);
    expect(mgr.join("s5", "good_name-42").ok).toBe(true);
  });

  it("forgets nickname on leave so it can be reused", () => {
    const { mgr } = harness();
    mgr.join("s1", "Felix");
    mgr.leave("s1");
    expect(mgr.join("s2", "felix").ok).toBe(true);
  });

  it("creates challenge and expires it via setTimeout in real time", async () => {
    const events: unknown[] = [];
    const mgr = new LobbyManager({
      challengeTtlMs: 20,
      broadcastIntervalMs: 0,
      onBroadcast: () => events.push("state"),
      onChallengeIncoming: (sid, c) => events.push({ sid, c }),
      onChallengeCancelled: (id, reason) => events.push({ id, reason }),
    });
    mgr.join("s1", "Aaa");
    mgr.join("s2", "Bbb");
    const res = mgr.challenge("s1", "s2");
    expect(res.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 60));
    const cancelEv = events.find((e) => typeof e === "object" && e !== null && "reason" in e);
    expect(cancelEv).toBeDefined();
  });
});
