# AGENTS.md — The Sheep's Head

This file follows the [agents.md](https://agents.md) standard. Every coding agent that touches this repository **must** read the nearest `AGENTS.md` to the file it is editing before making changes. Nested per-package `AGENTS.md` files override this one within their scope.

## Project overview

The Sheep's Head is a browser-based, 1v1, grim-dark 16-bit pixel-art card-battler. The mechanic is Schafkopf-style trick-taking; the trick-point delta at the end of each hand becomes HP damage. First player to 0 HP (from 30) loses. See [`architecture.md`](architecture.md) for the full blueprint.

- **Tech stack:** Node.js 22 · TypeScript · Socket.io 4 · Express · React 18 · Vite · Zustand · SQLite (`better-sqlite3`) · Docker Compose · Vagrant (alt).
- **Workspace layout:** pnpm workspaces — `packages/shared`, `packages/engine`, `packages/backend`, `packages/frontend`, plus `infra/` and `scripts/`.
- **Authority model:** server is authoritative; clients send intents and reconcile to server state.

## Dev environment

- **Node:** 22 LTS (pin via `.nvmrc` once scaffolded).
- **Package manager:** `pnpm` (do not introduce `npm` or `yarn` lockfiles).
- **Local run:** `make up` (Docker Compose). `make down`, `make logs`, `make test`, `make seed` are the other public targets.
- **Ports:** `8080` web, `3001` api.
- **OS target:** Ubuntu 24.04 inside the container/VM; host can be any Linux/macOS/WSL.

## Build & test commands

| Task                  | Command                                  |
| --------------------- | ---------------------------------------- |
| Install               | `pnpm install`                           |
| Build all             | `pnpm -r build`                          |
| Run all tests         | `pnpm -r test`                           |
| Lint                  | `pnpm -r lint`                           |
| Typecheck             | `pnpm -r typecheck`                      |
| Run engine bench      | `pnpm -F engine run bench`               |
| Start local stack     | `make up`                                |
| Stop local stack      | `make down`                              |
| Tail logs             | `make logs`                              |

Every PR / agent task must end with `pnpm -r lint && pnpm -r test` green.

## Code style

- **TypeScript everywhere.** No `.js` source files except generated output.
- **`strict: true`** in every `tsconfig`. No `any` without an inline `// reason:` justification.
- **Formatting:** Prettier (default config). No bikeshedding.
- **Linting:** ESLint with `@typescript-eslint` recommended + `eslint-config-prettier`.
- **Imports:** absolute paths via TS path aliases inside a package; cross-package imports go through the package's public entry only.
- **Comments:** explain *why*, never narrate *what*. No `// Import the module`-style noise.
- **No emojis** in code, commits, or docs unless a UX spec demands one.

## Module boundaries (HARD)

These rules are mechanical — CI should reject violations:

- `packages/engine` **must not** import `socket.io`, `express`, `react`, `fs`, `better-sqlite3`, or anything DOM/Node-runtime-specific. Pure TypeScript only.
- `packages/backend` **must not** import `react` or DOM globals.
- `packages/frontend` **must not** import `better-sqlite3`, `socket.io` (server), or any backend internals — only `socket.io-client` and `packages/shared`.
- All three runtime packages may depend on `packages/shared`.

## Testing conventions

- **Framework:** Vitest across all packages.
- **Engine tests** are deterministic — every test that touches randomness seeds the RNG explicitly.
- **Backend tests** use `socket.io-client` against an in-process server; no real network.
- **Frontend tests** use Testing Library; no real socket — the socket store is mockable.
- New features ship with tests in the same PR.

## Commit & PR conventions

- Conventional Commits: `feat(engine): add follow-suit enforcement`, `fix(backend): close socket on disconnect`, etc.
- Scope is the package name (`engine`, `backend`, `frontend`, `infra`, `shared`) or `repo` for cross-cutting.
- PR title mirrors the commit title.
- PR body: what changed, why, and how it was tested. Reference the agent task ID from `delegation.md` when applicable.

## Security gotchas

- Nicknames are user-controlled. Validate with regex `^[a-zA-Z0-9_-]{2,16}$` and case-insensitive uniqueness *before* echoing back.
- `chat:say` text is rate-limited and never rendered via `innerHTML` — React text nodes only.
- `resumeToken` is an HMAC; the secret comes from `process.env.SESSION_SECRET` and **must not** be hardcoded.
- Never log nicknames or chat content above `debug` level.

## How to extend

- Adding a socket event → edit `packages/shared/src/events.ts` first, then both server handler and client store.
- Adding a card rule → engine PR only; no backend or frontend changes should be needed.
- Adding a UI screen → new file under `packages/frontend/src/screens/` + a route in `Router.tsx`.

## Phase 2 sub-agent rules

When a sub-agent is spawned per [`delegation.md`](delegation.md):

1. Read this file, then the nearest sub-package `AGENTS.md`, then your task's prompt.
2. Do **not** edit files outside your declared scope.
3. End with all checks green and a short PR-style summary.
