import { createServer, type Server as HttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import express, { type Express } from "express";
import { Server as IOServer } from "socket.io";
import { EVENTS } from "./shared.js";
import { bindHandlers } from "./sockets/handlers.js";
import { LobbyManager } from "./lobby/LobbyManager.js";
import { GameManager } from "./match/GameManager.js";
import { createShadeScheduler, type ShadeSchedulerOptions } from "./match/Shade.js";
import { createResumeTokenSigner } from "./auth/resumeToken.js";
import {
  createNullRepository,
  createSqliteRepository,
  type MatchRepository,
} from "./persistence/sqlite.js";

export interface AppHandles {
  app: Express;
  http: HttpServer;
  io: IOServer;
  lobby: LobbyManager;
  game: GameManager;
  repo: MatchRepository;
  close: () => Promise<void>;
}

export interface CreateAppOptions {
  sessionSecret: string;
  repository?: MatchRepository;
  /** Override disconnect grace for tests. */
  disconnectGraceMs?: number;
  /** Shade AI inter-move delay; defaults from SHADE_* env in main(). */
  shade?: ShadeSchedulerOptions;
}

export function createApp(opts: CreateAppOptions): AppHandles {
  if (!opts.sessionSecret) {
    throw new Error("SESSION_SECRET is required");
  }

  const app = express();
  app.disable("x-powered-by");
  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true });
  });

  const http = createServer(app);
  const io = new IOServer(http, {
    cors: { origin: true, credentials: false },
    serveClient: false,
  });

  const repo: MatchRepository = opts.repository ?? createNullRepository();
  const signer = createResumeTokenSigner(opts.sessionSecret);
  const shade = createShadeScheduler(opts.shade ?? {});

  const lobby = new LobbyManager({
    onBroadcast: (state) => {
      io.emit(EVENTS.LOBBY_STATE, state);
    },
    onChallengeIncoming: (toSocketId, challenge) => {
      io.to(toSocketId).emit(EVENTS.LOBBY_CHALLENGE_INCOMING, challenge);
    },
    onChallengeCancelled: (challengeId, reason) => {
      io.emit(EVENTS.LOBBY_CHALLENGE_CANCELLED, { challengeId, reason });
    },
  });

  const game = new GameManager({
    signer,
    repo,
    shade,
    disconnectGraceMs: opts.disconnectGraceMs,
    emitter: {
      toSocket: (socketId, event, payload) => {
        io.to(socketId).emit(event, payload);
      },
    },
  });

  bindHandlers({ io, lobby, game });

  return {
    app,
    http,
    io,
    lobby,
    game,
    repo,
    close: async () => {
      shade.cancelAll();
      game.dispose();
      lobby.dispose();
      await new Promise<void>((resolve) => io.close(() => resolve()));
      await new Promise<void>((resolve) => http.close(() => resolve()));
      repo.close();
    },
  };
}

async function main(): Promise<void> {
  const port = Number(process.env.PORT ?? 3001);
  const env = process.env.NODE_ENV ?? "development";
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    if (env === "production") {
      console.error("SESSION_SECRET missing — refusing to start in production");
      process.exit(1);
    }
    console.warn("SESSION_SECRET missing — using insecure default for non-production");
  }
  const repoPath = process.env.SQLITE_PATH;
  let repository: MatchRepository;
  try {
    repository = createSqliteRepository(repoPath ? { filename: repoPath } : {});
  } catch (err) {
    console.warn("sqlite unavailable, using null repository", err);
    repository = createNullRepository();
  }
  const minDelay = Number(process.env.SHADE_MIN_DELAY_MS ?? "600");
  const maxDelay = Number(process.env.SHADE_MAX_DELAY_MS ?? "1200");
  const { http, close } = createApp({
    sessionSecret: sessionSecret ?? "dev-insecure-secret",
    repository,
    shade: {
      minDelayMs: Number.isFinite(minDelay) ? minDelay : 600,
      maxDelayMs: Number.isFinite(maxDelay) ? maxDelay : 1200,
    },
  });

  http.listen(port, () => {
    console.log(JSON.stringify({ level: "info", msg: "backend listening", port }));
  });

  const shutdown = async (sig: string): Promise<void> => {
    console.log(JSON.stringify({ level: "info", msg: "shutting down", sig }));
    await close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

const isEntry = process.argv[1] === fileURLToPath(import.meta.url);

if (isEntry) {
  void main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
