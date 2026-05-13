# AGENTS.md — `packages/backend/`

Scope: HTTP + WebSocket gateway, lobby/matchmaking orchestration, match lifecycle, persistence wiring. The backend is the authoritative game host.

## Hard rules

- **No game rules here.** Always call into `@sheepshead/engine`. If you need a rule and the engine doesn't expose it, send a PR to the engine package first.
- **No DOM/React imports.** This is a Node-only package.
- **Server is authoritative.** Validate every client intent via `Engine.legalMoves` before mutating state. Never echo client-supplied state back as truth.
- **Redact before broadcast.** `match:state` payloads omit the opponent's hand contents.
- **Errors carry codes.** Every error path emits `{ ok: false, code, message }` with a stable `code` string (`E_NICK_TAKEN`, `E_ILLEGAL_MOVE`, `E_NOT_YOUR_TURN`, `E_MATCH_NOT_FOUND`, ...). Document new codes in `architecture.md` §6.

## Layout

- `src/server.ts` — Express + Socket.io bootstrap, healthcheck, graceful shutdown.
- `src/sockets/handlers.ts` — one handler module per event group (`lobby`, `match`, `chat`). Handlers are thin: parse → validate → delegate.
- `src/lobby/LobbyManager.ts` — in-memory nickname registry, challenge book, presence broadcast.
- `src/match/GameManager.ts` — owns active `GameState` instances; orchestrates turn flow + AI moves; emits redacted state.
- `src/persistence/sqlite.ts` — append-only match history. Used by `GameManager` on `match:end`. Wrapped behind an interface so it can be swapped for Redis later.

## Concurrency

- Single Node process; no shared state between processes. If we ever scale out, lobby + match must move behind Redis pub/sub (out of scope for v1).
- Every per-match action is serialized through that match's queue — no two events for the same match interleave.

## Tests

- Vitest + in-process Socket.io server + `socket.io-client`.
- Tests live in `test/`. Cover: nickname uniqueness, challenge accept/decline/expire, match start → trick → hand → match end, AI match, disconnect grace.

## Out of scope

- React, CSS, sprites.
- Schafkopf rule details (engine).
- Container/nginx config (infra).
