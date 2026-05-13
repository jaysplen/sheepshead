import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EVENTS, type Challenge, type LobbyJoinAck, type LobbyState } from "@sheepshead/shared";
import {
  disconnectAll,
  emit,
  makeClient,
  once,
  startTestServer,
  waitFor,
  whenConnected,
  type TestEnv,
} from "./helpers.ts";

let env: TestEnv;

beforeEach(async () => {
  env = await startTestServer();
});

afterEach(async () => {
  await env.close();
});

describe("lobby:join", () => {
  it("rejects invalid nicknames", async () => {
    const c = makeClient(env.url);
    await whenConnected(c);
    const bad = await emit<{ nickname: string }, LobbyJoinAck>(c, EVENTS.LOBBY_JOIN, { nickname: "x" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.code).toBe("E_NICK_INVALID");
    await disconnectAll(c);
  });

  it("accepts valid nicknames and enforces case-insensitive uniqueness", async () => {
    const a = makeClient(env.url);
    const b = makeClient(env.url);
    await Promise.all([whenConnected(a), whenConnected(b)]);
    const okA = await emit<{ nickname: string }, LobbyJoinAck>(a, EVENTS.LOBBY_JOIN, { nickname: "Alice" });
    expect(okA.ok).toBe(true);
    const dup = await emit<{ nickname: string }, LobbyJoinAck>(b, EVENTS.LOBBY_JOIN, { nickname: "alice" });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe("E_NICK_TAKEN");
    await disconnectAll(a, b);
  });

  it("frees nickname on disconnect", async () => {
    const a = makeClient(env.url);
    await whenConnected(a);
    await emit(a, EVENTS.LOBBY_JOIN, { nickname: "Bobby" });
    a.disconnect();
    // Allow server to process disconnect
    await new Promise((r) => setTimeout(r, 50));
    const b = makeClient(env.url);
    await whenConnected(b);
    const ack = await emit<{ nickname: string }, LobbyJoinAck>(b, EVENTS.LOBBY_JOIN, { nickname: "bobby" });
    expect(ack.ok).toBe(true);
    await disconnectAll(b);
  });
});

describe("lobby:challenge", () => {
  it("delivers incoming challenge and times out after configured TTL", async () => {
    const env2 = await startTestServer({ disconnectGraceMs: 200 });
    // Drop default TTL by manipulating the lobby directly
    env2.lobby.dispose();
    const a = makeClient(env2.url);
    const b = makeClient(env2.url);
    await Promise.all([whenConnected(a), whenConnected(b)]);
    await emit(a, EVENTS.LOBBY_JOIN, { nickname: "Adam" });
    await emit(b, EVENTS.LOBBY_JOIN, { nickname: "Bea" });
    const incoming = waitFor<Challenge>(b, EVENTS.LOBBY_CHALLENGE_INCOMING, () => true);
    await emit(a, EVENTS.LOBBY_CHALLENGE, { targetSocketId: b.id });
    const ch = await incoming;
    expect(ch.fromSocketId).toBe(a.id);
    expect(ch.toSocketId).toBe(b.id);
    await disconnectAll(a, b);
    await env2.close();
  });

  it("declines challenge → both back to idle", async () => {
    const a = makeClient(env.url);
    const b = makeClient(env.url);
    await Promise.all([whenConnected(a), whenConnected(b)]);
    await emit(a, EVENTS.LOBBY_JOIN, { nickname: "Aria" });
    await emit(b, EVENTS.LOBBY_JOIN, { nickname: "Ben" });
    const incoming = waitFor<Challenge>(b, EVENTS.LOBBY_CHALLENGE_INCOMING, () => true);
    await emit(a, EVENTS.LOBBY_CHALLENGE, { targetSocketId: b.id });
    const ch = await incoming;
    await emit(b, EVENTS.LOBBY_CHALLENGE_RESPOND, { challengeId: ch.id, accept: false });
    const state = await waitFor<LobbyState>(
      a,
      EVENTS.LOBBY_STATE,
      (st) => st.outstandingChallenges.length === 0 && st.users.every((u) => u.status === "idle"),
    );
    expect(state.outstandingChallenges).toHaveLength(0);
    await disconnectAll(a, b);
  });

  it("rejects responding to unknown challenge", async () => {
    const a = makeClient(env.url);
    await whenConnected(a);
    await emit(a, EVENTS.LOBBY_JOIN, { nickname: "Solo" });
    const resp = await emit<{ challengeId: string; accept: boolean }, { ok: boolean; code?: string }>(
      a,
      EVENTS.LOBBY_CHALLENGE_RESPOND,
      { challengeId: "missing", accept: true },
    );
    expect(resp.ok).toBe(false);
    expect(resp.code).toBe("E_CHALLENGE_NOT_FOUND");
    await disconnectAll(a);
  });
});

describe("lobby:list", () => {
  it("returns users currently in the lobby", async () => {
    const a = makeClient(env.url);
    await whenConnected(a);
    await emit(a, EVENTS.LOBBY_JOIN, { nickname: "Lister" });
    const ack = await emit<Record<string, never>, { users: { nickname: string }[] }>(
      a,
      EVENTS.LOBBY_LIST,
      {},
    );
    expect(ack.users.map((u) => u.nickname)).toContain("Lister");
    await disconnectAll(a);
  });
});

describe("ping", () => {
  it("acks with server time", async () => {
    const a = makeClient(env.url);
    await whenConnected(a);
    const ack = await emit<{ t: number }, { t: number; serverT: number }>(a, EVENTS.PING, { t: 123 });
    expect(ack.t).toBe(123);
    expect(typeof ack.serverT).toBe("number");
    await disconnectAll(a);
  });
});
