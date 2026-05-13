# Phase 2 — Sub-Agent Delegation Plan

> Companion document to [`architecture.md`](architecture.md). Every agent below has a hard scope; cross-cutting concerns are pinned in [`AGENTS.md`](AGENTS.md). Sub-agents must read the nearest `AGENTS.md` before editing.

## Dependency graph

```mermaid
flowchart TB
  A1["Agent 1 — DevOps<br/>infra/ + Makefile + docker-compose<br/>+ Vagrantfile + nginx"]
  A2["Agent 2 — Shared Types<br/>packages/shared/<br/>(unblocks A3 + A4 + A5)"]
  A3["Agent 3 — Game Engine<br/>packages/engine/<br/>rules + AI + RNG + tests"]
  A4["Agent 4 — Backend Core<br/>packages/backend/<br/>socket gateway + lobby + match mgr"]
  A5["Agent 5 — Frontend UI<br/>packages/frontend/<br/>screens + components + store"]
  A6["Agent 6 — Pixel Art<br/>placeholder sprite pack<br/>+ style tokens"]
  A7["Agent 7 — Integration<br/>e2e smoke + AI bench + polish"]

  A2 --> A3
  A2 --> A4
  A2 --> A5
  A3 --> A4
  A6 --> A5
  A1 -.parallel.-> A2
  A1 -.parallel.-> A3
  A1 -.parallel.-> A4
  A1 -.parallel.-> A5
  A3 --> A7
  A4 --> A7
  A5 --> A7
```

## Execution order

- **Wave 1 (parallel):** A1 DevOps · A2 Shared Types · A6 Pixel Art.
- **Wave 2 (parallel, after A2):** A3 Game Engine · A5 Frontend (skeleton; can mock socket).
- **Wave 3 (after A3 + A2):** A4 Backend Core.
- **Wave 4:** A7 Integration.

Each agent's prompt is a self-contained block. Paste it verbatim into a fresh sub-agent run. Each prompt starts with the same preamble so the agent loads context correctly.

---

## Standard preamble (prepended to every agent prompt)

```
You are a specialist sub-agent contributing to "The Sheep's Head", a browser-based
1v1 Schafkopf card-battler. The repository follows the agents.md standard.

Mandatory reading order before you write any code:
  1. /home/jsplendid/projects/sheepshead/AGENTS.md           — repo-wide conventions.
  2. /home/jsplendid/projects/sheepshead/architecture.md     — the technical blueprint.
  3. The AGENTS.md inside the package you are assigned to (see "Scope" below).

Hard rules:
  - Stay strictly inside your declared scope. Do not edit files in other packages.
  - All TypeScript is strict mode. No `any` without an inline reason.
  - End with `pnpm -r lint && pnpm -r test` green for your package.
  - Use Conventional Commit style for any commit messages.
  - No emojis in code, commits, or docs.
```

---

## Agent 1 — DevOps

**Scope:** `infra/`, `Makefile`, `docker-compose.yml`, `Vagrantfile`, root `package.json` workspace bootstrap (no source).
**Depends on:** nothing.
**Unblocks:** everyone (enables `make up`).
**Acceptance tests:**
- `make up` boots cleanly on a fresh Ubuntu 24.04 host with only Docker installed.
- `curl http://localhost:3001/healthz` returns 200 within 30s of `make up`.
- `http://localhost:8080/` serves a minimal placeholder page (frontend stub agent A5 will replace it).
- `vagrant up` provisions Ubuntu 24.04, installs Docker, and ends with the same services reachable on the host.
- `make down` stops and removes all containers.
- No secrets committed. `.env.example` documents `SESSION_SECRET`.

**Prompt to paste:**

```
<<STANDARD PREAMBLE>>

Scope: infra/, root Makefile, docker-compose.yml, Vagrantfile, pnpm workspace bootstrap.

Deliverables:
  1. Root `package.json` + `pnpm-workspace.yaml` + `tsconfig.base.json` declaring the
     four packages (shared, engine, backend, frontend) — empty package stubs are fine.
  2. `docker-compose.yml` with two services:
       - `api`  — built from `infra/api.Dockerfile`, exposes 3001, healthcheck on /healthz.
       - `web`  — built from `infra/web.Dockerfile` (nginx:alpine), exposes 8080,
                  proxies /socket.io to api:3001 via nginx.conf.
  3. `infra/api.Dockerfile` — multi-stage, `node:22-slim` base, installs pnpm,
     builds the backend (will be a no-op stub for now) and starts it.
  4. `infra/web.Dockerfile` — multi-stage, builds frontend (stub for now) then
     copies bundle into `nginx:alpine`.
  5. `infra/nginx.conf` — serves /, proxies /socket.io (WebSocket upgrade headers!).
  6. `Vagrantfile` — Ubuntu 24.04, forwards 8080 and 3001, runs `infra/provision.sh`.
  7. `infra/provision.sh` — apt update, install docker.io + docker-compose-plugin,
     enable docker service, run `make up` at the end.
  8. `Makefile` targets: up, down, logs, test, seed, build, clean.
  9. `.env.example` with `SESSION_SECRET=change-me`.

Out of scope: any source code under packages/. If a stub is needed for the Docker
build to succeed, create a minimal stub package.json + index.ts that prints "stub".

Acceptance:
  - `make up` succeeds; `curl localhost:3001/healthz` returns 200 in <30s.
  - `make down` returns to clean state.
  - No application logic written.
```

---

## Agent 2 — Shared Types

**Scope:** `packages/shared/` only.
**Depends on:** nothing (just `architecture.md`).
**Unblocks:** A3, A4, A5.
**Acceptance tests:**
- `pnpm -F @sheepshead/shared run typecheck` passes.
- Every type in `architecture.md` §2 is exported.
- Every event in `architecture.md` §3 has a constant in `EVENTS` and a payload type in `PAYLOADS`.

**Prompt to paste:**

```
<<STANDARD PREAMBLE>>

Scope: packages/shared/ only.

Deliverables:
  - src/types.ts — every interface from architecture.md §2 (Card, Suit, Rank,
    Player, Trick, PlayedCard, Hand, GameState, HandResult, LobbyUser,
    Challenge, LobbyState). Match field names exactly.
  - src/events.ts — string constants (e.g. `export const EVENTS = { LOBBY_JOIN: "lobby:join", ... } as const;`)
    AND a `PAYLOADS` mapped type linking each event to its payload interface.
    Cover every event listed in architecture.md §3.1 and §3.2.
  - src/index.ts — re-exports everything from types.ts and events.ts.
  - package.json with name `@sheepshead/shared`, no runtime dependencies.
  - tsconfig.json extending the root tsconfig.base.json.

Out of scope: any runtime logic. This package must compile but should have no
imports beyond TypeScript-internal ones.

Acceptance:
  - `pnpm -F @sheepshead/shared run typecheck` passes.
  - `import { Card, EVENTS } from "@sheepshead/shared"` works from a sibling stub.
```

---

## Agent 3 — Game Engine

**Scope:** `packages/engine/` only.
**Depends on:** A2.
**Unblocks:** A4, A7.
**Acceptance tests:**
- All public functions in `architecture.md` §4 are implemented and exported.
- Vitest suite covers: card values, trump ordering, follow-suit (both phases), trick resolution, hand resolution, damage translation, AI determinism. Line coverage ≥95% for `rules.ts` and `state.ts`.
- `pnpm -F @sheepshead/engine run bench` runs 1000 AI-vs-AI seeded matches without crashing; each match terminates with a winner.

**Prompt to paste:**

```
<<STANDARD PREAMBLE>>

Scope: packages/engine/ only.

Read packages/engine/AGENTS.md FIRST. The hard purity rules are non-negotiable:
no imports from socket.io, express, react, fs, path, os, better-sqlite3, or any
DOM/Node-runtime API.

Deliverables:
  - src/rng.ts — seeded PRNG (mulberry32 or sfc32). Export `createRng(seed: string)`.
  - src/deck.ts — `createDeck(seed)` returns a shuffled 32-card deck; encode
    points per architecture.md §4.1.
  - src/rules.ts — `legalMoves`, `evaluateTrick`. Implement Schafkopf trump tiers
    EXACTLY per architecture.md §4.2 and §4.3, and the 1v1 stock-draw follow-suit
    rule per §4.4.
  - src/state.ts — `dealHand`, `applyMove`, `resolveHand`, `isMatchOver`.
    Immutability: return new state objects, never mutate inputs.
  - src/ai/shade.ts — `chooseMove`, `chooseTrump` per architecture.md §4.7.
    Deterministic given the same seed.
  - src/index.ts — public exports only (the seven engine functions + AI exports).
  - test/engine.spec.ts — Vitest, covering the cases enumerated above. Use
    fixed seeds; no randomness in tests.
  - scripts/bench.ts (or src/bench.ts wired via package.json `bench` script) —
    runs 1000 AI-vs-AI matches with distinct seeds, asserts all terminate.

Out of scope: socket events, persistence, UI. If you find yourself needing one
of those, that's a signal to stop and reconsider the API boundary.

Acceptance:
  - `pnpm -F @sheepshead/engine run test` — green, ≥95% line coverage on rules.ts + state.ts.
  - `pnpm -F @sheepshead/engine run bench` — 1000 matches, all terminate, no throws.
```

---

## Agent 4 — Backend Core

**Scope:** `packages/backend/` only.
**Depends on:** A2, A3.
**Unblocks:** A7.
**Acceptance tests:**
- All socket events in `architecture.md` §3 are implemented and validated.
- Integration tests (Vitest + `socket.io-client` against in-process server) cover: nickname uniqueness, challenge accept/decline/expire, match start → trick → hand → match end, AI match end-to-end, disconnect grace.
- `/healthz` returns 200.
- SQLite match history is written on `match:end`.

**Prompt to paste:**

```
<<STANDARD PREAMBLE>>

Scope: packages/backend/ only.

Read packages/backend/AGENTS.md FIRST. You may NOT implement game rules here —
always call into @sheepshead/engine. You may NOT import react or DOM globals.

Deliverables:
  - src/server.ts — Express + Socket.io bootstrap. Routes: GET /healthz (200).
    Reads SESSION_SECRET from env; refuses to start if missing in production mode.
  - src/sockets/handlers.ts (or split per group: lobbyHandlers.ts, matchHandlers.ts,
    chatHandlers.ts) — bind every event from architecture.md §3.1. Every handler:
    parse → validate → delegate → ack-or-emit. Use the EVENTS constants from
    @sheepshead/shared; never hardcode strings.
  - src/lobby/LobbyManager.ts — in-memory nickname registry (case-insensitive,
    regex ^[a-zA-Z0-9_-]{2,16}$), challenge book with 30s expiry, presence
    broadcast (throttled ~5/s).
  - src/match/GameManager.ts — owns active GameState instances; orchestrates
    turn flow; calls Engine for legalMoves/applyMove/resolveHand; emits redacted
    state via `match:state`; manages the disconnect grace timer (30s).
  - src/match/Shade.ts — thin wrapper that schedules AI moves via engine's
    chooseMove with realistic 600–1200ms delay for game feel.
  - src/persistence/sqlite.ts — interface + better-sqlite3 implementation;
    `recordMatch(result: MatchSummary): void`. Wraps schema migration on boot.
  - src/auth/resumeToken.ts — HMAC-SHA256 mint/verify using SESSION_SECRET.
  - test/lobby.spec.ts, test/match.spec.ts, test/ai.spec.ts — Vitest +
    in-process Socket.io server + socket.io-client.

Error codes (stable, documented in architecture.md §6):
  E_NICK_TAKEN, E_NICK_INVALID, E_ILLEGAL_MOVE, E_NOT_YOUR_TURN,
  E_MATCH_NOT_FOUND, E_NOT_DECLARER, E_CHALLENGE_EXPIRED, E_RATE_LIMITED.

Out of scope: rule logic (engine), UI, infra config.

Acceptance:
  - `pnpm -F @sheepshead/backend run test` green.
  - `make up` (with A1 in place) yields a healthy api container.
```

---

## Agent 5 — Frontend UI

**Scope:** `packages/frontend/` only.
**Depends on:** A2; works against a mocked socket store until A4 lands.
**Unblocks:** A7.
**Acceptance tests:**
- All three screens (Login, Tavern, Match) render.
- Card grid renders the full 32-card deck without layout glitches at 1× and 2× zoom.
- HP bar animates from 30 → 0 in tests via the store.
- Nickname validation matches server regex (`^[a-zA-Z0-9_-]{2,16}$`) and shows inline error.
- Vitest + Testing Library suite green.

**Prompt to paste:**

```
<<STANDARD PREAMBLE>>

Scope: packages/frontend/ only.

Read packages/frontend/AGENTS.md FIRST. Pixel-art correctness is enforced:
image-rendering: pixelated, integer scaling only, palette via CSS variables.

Deliverables:
  - index.html, vite.config.ts (with /socket.io proxy for dev), src/main.tsx.
  - src/app/Router.tsx — three routes: "/", "/tavern", "/match/:id".
  - src/screens/Login.tsx — nickname input with regex validation, "Enter Tavern"
    button, error display on E_NICK_TAKEN / E_NICK_INVALID.
  - src/screens/Tavern.tsx — list of LobbyUsers (live), "Challenge" button per
    user, "Play The Shade" button, incoming-challenge modal.
  - src/screens/Match.tsx — opponent bar (avatar/nick/HP/hand-count), trick area
    (slots for both plays), own hand (clickable cards filtered by legal_moves),
    trump declaration UI (when declarer & phase=declare), turn indicator,
    end-of-hand summary toast.
  - src/components/Card.tsx, Hand.tsx, TrickArea.tsx, HpBar.tsx, TrumpPicker.tsx,
    ChallengeModal.tsx. All components keyboard-accessible.
  - src/store/socket.ts — Zustand store wrapping a single socket.io-client
    instance. Slices: connection, lobby, match, chat. Expose actions; UI never
    calls socket.emit directly.
  - src/styles/pixel.css — global CSS variables: --ink, --ash, --blood, --brass,
    --bone, --gaslamp. Pixel-art helper classes.
  - src/assets/sprites/ — consume Agent 6's pack; placeholder colored squares if
    A6 hasn't landed yet.
  - test/ — Vitest + Testing Library, mocking the store.

Mock backend mode: env flag VITE_MOCK_BACKEND=1 enables an in-memory mock socket
that exercises every screen so this package is testable without A4.

Out of scope: game rules, server logic, persistence.

Acceptance:
  - `pnpm -F @sheepshead/frontend run test` green.
  - `pnpm -F @sheepshead/frontend run build` produces a static bundle nginx can serve.
  - Manual: in VITE_MOCK_BACKEND=1, you can play a full mock match end-to-end.
```

---

## Agent 6 — Pixel Art / Asset Pack

**Scope:** `packages/frontend/src/assets/sprites/` only.
**Depends on:** nothing.
**Unblocks:** A5 (cosmetically — A5 can ship with placeholders).
**Acceptance tests:**
- 32 card sprites (8 ranks × 4 suits) at native 32×48 PNG. Card-back at 32×48.
- UI sprites: HP-pip, turn-marker, trump-suit-badge ×4, "challenge" pennant.
- Effect sprites: card-glow (on legal move), damage-burst (on HP loss).
- Style guide markdown at `packages/frontend/src/assets/sprites/STYLE.md` defining the palette and silhouette rules.

**Prompt to paste:**

```
<<STANDARD PREAMBLE>>

Scope: packages/frontend/src/assets/sprites/ only.

You are producing a placeholder-quality but cohesive pixel-art pack. Style:
grim-dark fantasy, 16-bit, gothic horror. Palette dominated by ink-black,
ash-grey, blood-red, brass, bone-white, gaslamp-yellow. Think "Bloodborne as
pixel art".

Deliverables:
  - cards/<suit>-<rank>.png — 32 files at 32x48 px, 8-bit indexed PNG.
    Suits: eichel, gras, herz, schellen. Ranks: 7, 8, 9, U, O, K, 10, A.
    Obers should be visually heavier than Unters (canonical Schafkopf weight).
  - cards/back.png — 32x48 card back.
  - ui/hp-pip.png, ui/turn-marker.png, ui/trump-<suit>.png ×4, ui/pennant.png.
  - effects/glow.png, effects/damage-burst.png (4-frame strip).
  - STYLE.md — palette hex codes, silhouette rules, do/don't examples, naming
    convention.

Hard constraints:
  - PNG only. No SVG. No JPG.
  - Native resolution; do not pre-scale. The frontend handles integer scaling.
  - Transparent backgrounds (alpha channel preserved).

Out of scope: animation logic, CSS, components.

Acceptance:
  - All 32 cards present and visually distinguishable at 1x scale.
  - STYLE.md committed and referenced from packages/frontend/AGENTS.md.
```

---

## Agent 7 — Integration & Polish

**Scope:** repo-wide, but read-only on package internals; only edits CI, e2e scripts, the AI bench wiring, and small bug fixes that surface during integration.
**Depends on:** A3, A4, A5 (and ideally A1).
**Unblocks:** "v0.1 playable".
**Acceptance tests:**
- `make up` followed by a Playwright (or Puppeteer) script: two browsers join with different nicknames, challenge, play a full match against The Shade, hit `match:end`. Script exits 0.
- `scripts/seed-ai-bench.ts` runs 1000 AI-vs-AI matches and emits a summary (avg hand count, avg damage, win-rate by trump suit).
- `.github/workflows/ci.yml` runs lint + typecheck + test across all packages on push.

**Prompt to paste:**

```
<<STANDARD PREAMBLE>>

Scope: cross-package integration. You may edit:
  - scripts/
  - .github/workflows/
  - Root Makefile (additive only)
  - Test-only files in each package
You may NOT change package source files except to fix small integration bugs
(<10 LOC each). For larger fixes, file an issue and stop.

Deliverables:
  - scripts/e2e.ts — Playwright script that boots two headless browsers,
    joins lobby with distinct nicknames, challenges, plays a full match
    against The Shade, asserts match:end fires. Wired into `make e2e`.
  - scripts/seed-ai-bench.ts — already stubbed by A3; here you wrap it to
    emit a JSON summary (n_matches, avg_hands, avg_damage_per_hand,
    win_rate_by_declarer, win_rate_by_trump_suit). Wired into `make seed`.
  - .github/workflows/ci.yml — node 22, pnpm install, lint, typecheck, test
    across all packages. Cache pnpm store. Run e2e via Docker on PR.
  - README updates: "Status: v0.1 playable" + a screenshot.

Acceptance:
  - `make up && make e2e` exits 0 from a fresh clone.
  - CI green on a sample PR.
```

---

## Cross-agent invariants (CI should enforce)

- `packages/engine` source tree contains zero imports of: `socket.io`, `express`, `react`, `fs`, `path`, `os`, `better-sqlite3`.
- `packages/backend` source tree contains zero imports of: `react`, `react-dom`.
- `packages/frontend` source tree contains zero imports of: `socket.io` (server entry), `better-sqlite3`, `express`.
- Every package has `lint`, `typecheck`, `test` scripts in its `package.json`.
- Every public socket event has a corresponding entry in `@sheepshead/shared`'s `EVENTS` and `PAYLOADS`.

## Branching strategy (suggested)

- `main` is always green.
- Each agent works on `feat/<agent-N>-<slug>` (e.g. `feat/a3-engine-core`).
- Agent 7 owns the integration branch `integration/v0.1`.
