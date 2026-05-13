import { createRequire } from "node:module";
import type { Suit } from "../shared.js";

export interface MatchSummary {
  matchId: string;
  startedAt: number;
  endedAt: number;
  winnerId: string;
  loserId: string;
  reason: "hp" | "concede" | "disconnect";
  hands: number;
  rngSeed: string;
  players: Array<{ id: string; nickname: string; finalHp: number }>;
  trumpSuitsByHand: Suit[];
}

export interface MatchRepository {
  recordMatch(summary: MatchSummary): void;
  listRecent(limit?: number): MatchSummary[];
  close(): void;
}

interface RawRow {
  match_id: string;
  started_at: number;
  ended_at: number;
  winner_id: string;
  loser_id: string;
  reason: string;
  hands: number;
  rng_seed: string;
  players_json: string;
  trump_suits_json: string;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS matches (
  match_id        TEXT PRIMARY KEY,
  started_at      INTEGER NOT NULL,
  ended_at        INTEGER NOT NULL,
  winner_id       TEXT NOT NULL,
  loser_id        TEXT NOT NULL,
  reason          TEXT NOT NULL,
  hands           INTEGER NOT NULL,
  rng_seed        TEXT NOT NULL,
  players_json    TEXT NOT NULL,
  trump_suits_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS matches_ended_at ON matches(ended_at);
`;

export interface SqliteRepoOptions {
  /** path, ":memory:" for tests, or undefined to default. */
  filename?: string;
}

export function createSqliteRepository(opts: SqliteRepoOptions = {}): MatchRepository {
  const filename = opts.filename ?? ":memory:";
  const require = createRequire(import.meta.url);
  const Database = require("better-sqlite3") as typeof import("better-sqlite3");
  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.exec(SCHEMA);

  const insertStmt = db.prepare(`
    INSERT OR REPLACE INTO matches
      (match_id, started_at, ended_at, winner_id, loser_id, reason, hands, rng_seed, players_json, trump_suits_json)
    VALUES
      (@match_id, @started_at, @ended_at, @winner_id, @loser_id, @reason, @hands, @rng_seed, @players_json, @trump_suits_json)
  `);

  const listStmt = db.prepare(
    `SELECT * FROM matches ORDER BY ended_at DESC LIMIT @limit`,
  );

  return {
    recordMatch(summary) {
      insertStmt.run({
        match_id: summary.matchId,
        started_at: summary.startedAt,
        ended_at: summary.endedAt,
        winner_id: summary.winnerId,
        loser_id: summary.loserId,
        reason: summary.reason,
        hands: summary.hands,
        rng_seed: summary.rngSeed,
        players_json: JSON.stringify(summary.players),
        trump_suits_json: JSON.stringify(summary.trumpSuitsByHand),
      });
    },
    listRecent(limit = 50) {
      const rows = listStmt.all({ limit }) as RawRow[];
      return rows.map((r) => ({
        matchId: r.match_id,
        startedAt: r.started_at,
        endedAt: r.ended_at,
        winnerId: r.winner_id,
        loserId: r.loser_id,
        reason: r.reason as MatchSummary["reason"],
        hands: r.hands,
        rngSeed: r.rng_seed,
        players: JSON.parse(r.players_json) as MatchSummary["players"],
        trumpSuitsByHand: JSON.parse(r.trump_suits_json) as Suit[],
      }));
    },
    close() {
      db.close();
    },
  };
}

/** No-op repository for tests that don't need persistence. */
export function createNullRepository(): MatchRepository {
  return {
    recordMatch() {
      /* noop */
    },
    listRecent() {
      return [];
    },
    close() {
      /* noop */
    },
  };
}
