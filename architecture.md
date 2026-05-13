# The Sheep's Head — Technical Blueprint (Phase 1)

> A browser-based, 1v1, grim-dark 16-bit pixel-art card-battler.
> Mechanic: Schafkopf-style trick-taking → score-delta becomes HP damage → 30 HP knockout.
>
> **Status:** Phase 1 — approved with defaults on 2026-05-13.
> **Decisions locked:** D1 React+Vite+TS · D2 stock-draw 1v1 variant · D3 Docker Compose primary · D4 SQLite persistence · D5 ephemeral nicknames.

---

## 1. System Architecture

### 1.1 Stack

| Layer        | Choice                                                  | Notes                                                                 |
| ------------ | ------------------------------------------------------- | --------------------------------------------------------------------- |
| Frontend     | React 18 + Vite + TypeScript + Zustand                  | DOM sprites; `image-rendering: pixelated`; integer scaling            |
| Transport    | Socket.io 4 (WS)                                        | Client uses `socket.io-client`                                        |
| Backend      | Node.js 22 + TypeScript + Express + Socket.io           | Express serves health + (optionally) static bundle                    |
| Game engine  | Pure TypeScript module                                  | Zero I/O, zero socket imports — usable from server and from AI tests  |
| Persistence  | SQLite via `better-sqlite3`                             | Match history only; lobby + live games are in-memory                  |
| Local host   | Docker Compose (primary) + Vagrantfile (alternate)      | Ubuntu 24.04 base; `make up` is the single entry point                |
| Asset format | 16x16/32x32 PNG sprites + CSS sprite sheets             | Placeholder pack ships first; final art swapped in without code edits |

### 1.2 Component Diagram

```mermaid
flowchart LR
  Browser["Browser<br/>React + Vite client"]
  subgraph VM ["Local VM / Docker Host (Ubuntu 24.04)"]
    subgraph WebSvc ["web (nginx)"]
      Static["Static bundle"]
    end
    subgraph ApiSvc ["api (Node.js)"]
      HTTP["Express HTTP"]
      WS["Socket.io Gateway"]
      Lobby["LobbyManager<br/>(in-memory)"]
      GameMgr["GameManager<br/>(in-memory)"]
      Engine["Game Engine<br/>(pure TS)"]
      Shade["The Shade AI<br/>(heuristic)"]
      DB[("SQLite<br/>match history")]
    end
  end

  Browser -- "HTTP: assets" --> WebSvc
  Browser <-- "WSS: gameplay" --> WS
  WS --> Lobby
  WS --> GameMgr
  GameMgr --> Engine
  GameMgr --> Shade
  Shade --> Engine
  GameMgr --> DB
```

### 1.3 Authority & Trust Model

- **Server is authoritative.** Clients send *intents* (`match:play_card`, `match:declare_trump`); server validates every intent against `Engine.legalMoves(state)` before mutating state.
- **Hands are redacted** before broadcast: each player receives only their own hand; opponent hand collapses to a count.
- **Optimistic UI is animation-only.** Logical truth always reconciles to the next server payload.
- **Determinism.** Each match carries an `rngSeed`; deck-shuffles, AI tie-breaks, and tests all consume that seed.

### 1.4 Local Test Flow

```mermaid
sequenceDiagram
  participant Dev as Developer (host)
  participant Docker as docker compose
  participant Api as api container :3001
  participant Web as web container :8080
  participant Browser
  Dev->>Docker: make up  (or vagrant up && docker compose up)
  Docker->>Api: start node dist/server.js
  Docker->>Web: serve static bundle
  Dev->>Browser: open http://localhost:8080
  Browser->>Web: GET /
  Browser->>Api: WSS /socket.io
  Note over Api,Browser: Gameplay over WebSocket
```

Single entry point: `make up`. Other targets: `make down`, `make logs`, `make test`, `make seed`.

---

## 2. Data Models

All types live in `packages/shared` and are imported by both frontend and backend. Card IDs are short strings (`"herz-O"`) so they serialize cheaply over the wire.

### 2.1 Card & Deck

```ts
type Suit = "eichel" | "gras" | "herz" | "schellen";
type Rank = "7" | "8" | "9" | "U" | "O" | "K" | "10" | "A";

interface Card {
  id: string;          // e.g. "herz-O" — stable, unique within a deck
  suit: Suit;
  rank: Rank;
  points: number;      // A=11, 10=10, K=4, O=3, U=2, 7/8/9=0
  baseOrder: number;   // 0..7 — used when comparing same-suit non-trumps
}
```

Total point pool per hand = **120**.

### 2.2 Player

```ts
interface Player {
  id: string;                 // socket id (session lifetime)
  nickname: string;           // unique, validated, immutable per session
  hp: number;                 // starts at 30
  status: "idle" | "in_lobby" | "challenging" | "in_match" | "disconnected";
  matchId?: string;
}
```

### 2.3 Trick

```ts
interface PlayedCard { playerId: string; card: Card; }

interface Trick {
  index: number;              // 0..N-1 within a hand
  leaderId: string;
  plays: PlayedCard[];        // length 0..2 (1v1)
  winnerId?: string;
  pointsWon?: number;         // sum of card.points
}
```

### 2.4 Hand

```ts
interface Hand {
  number: number;             // 1..N (one match contains multiple hands)
  trumpSuit: Suit;            // declared at hand start
  declarerId: string;
  hands: Record<string, Card[]>;   // server-side only; redacted before send
  stock: Card[];              // 16-card face-down draw pile (1v1 adaptation)
  tricks: Trick[];
  currentTrickIndex: number;
  turnPlayerId: string;
  phase: "deal" | "declare" | "play" | "resolve";
}
```

### 2.5 GameState (Match)

```ts
interface GameState {
  matchId: string;
  players: [Player, Player];
  hp: Record<string, number>;       // playerId -> 30..0
  currentHand?: Hand;
  handHistory: HandResult[];
  rngSeed: string;
  phase: "waiting" | "playing" | "ended";
  winnerId?: string;
  createdAt: number;
}

interface HandResult {
  number: number;
  declarerId: string;
  trumpSuit: Suit;
  pointsByPlayer: Record<string, number>;
  damageDealt: number;              // |p1 - p2|
  damagedPlayerId: string;
}
```

### 2.6 Lobby

```ts
interface LobbyUser {
  socketId: string;
  nickname: string;
  status: "idle" | "challenging" | "challenged" | "in_match";
  joinedAt: number;
}

interface Challenge {
  id: string;
  fromSocketId: string;
  toSocketId: string;
  expiresAt: number;                // now + 30s
}

interface LobbyState {
  users: LobbyUser[];
  outstandingChallenges: Challenge[];
}
```

---

## 3. Socket Event Map

Events are discriminated-union payloads. Errors return on the same channel as `{ ok: false, code, message }`. Client-acks are used wherever the client needs synchronous confirmation.

### 3.1 Client → Server

| Event                       | Payload                                       | Notes                                                                                                                  |
| --------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `lobby:join`                | `{ nickname: string }`                        | Validates: case-insensitive uniqueness, trim, length 2–16, regex `^[a-zA-Z0-9_-]+$`. Ack: `{ ok, you?, error? }`.       |
| `lobby:leave`               | `{}`                                          |                                                                                                                        |
| `lobby:list`                | `{}`                                          | Ack: `{ users: LobbyUser[] }`.                                                                                          |
| `lobby:challenge`           | `{ targetSocketId: string }`                  | Creates a `Challenge` with 30s expiry.                                                                                  |
| `lobby:challenge_respond`   | `{ challengeId: string, accept: boolean }`    |                                                                                                                        |
| `lobby:play_ai`             | `{ difficulty: "shade" }`                     | Spawns a match against The Shade.                                                                                       |
| `match:declare_trump`       | `{ matchId, suit: Suit }`                     | Only declarer, only during `declare` phase.                                                                             |
| `match:play_card`           | `{ matchId, cardId: string }`                 | Validated via `Engine.legalMoves`.                                                                                      |
| `match:concede`             | `{ matchId }`                                 |                                                                                                                        |
| `match:rematch_request`     | `{ matchId }`                                 |                                                                                                                        |
| `chat:say`                  | `{ scope: "lobby" \| "match", text: string }` | Length-capped (256).                                                                                                    |
| `ping`                      | `{ t: number }`                               | Ack: `{ t, serverT: number }` for client-side clock sync.                                                                |

### 3.2 Server → Client

| Event                       | Payload                                                | Notes                                                              |
| --------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------ |
| `lobby:state`               | full `LobbyState`                                      | Broadcast on change, throttled ~5/s.                                |
| `lobby:challenge_incoming`  | `Challenge`                                            |                                                                    |
| `lobby:challenge_cancelled` | `{ challengeId, reason }`                              |                                                                    |
| `match:start`               | `{ matchId, opponent: Player, youAre: playerId, rngSeed, resumeToken }` |                                                    |
| `match:state`               | redacted `GameState`                                   | Own hand only; opponent hand → count.                              |
| `match:legal_moves`         | `{ matchId, cardIds: string[] }`                       | Sent whenever it becomes the recipient's turn.                     |
| `match:trick_resolved`      | `{ trick: Trick }`                                     | For animation timing.                                              |
| `match:hand_resolved`       | `HandResult & { hp: Record<string, number> }`          |                                                                    |
| `match:end`                 | `{ matchId, winnerId, reason: "hp" \| "concede" \| "disconnect" }` |                                                          |
| `match:error`               | `{ matchId, code, message }`                           |                                                                    |
| `chat:msg`                  | `{ from: nickname, scope, text, t }`                   |                                                                    |
| `system:notice`             | `{ level: "info"\|"warn"\|"error", text }`             |                                                                    |

### 3.3 Connection & Reconnection

- On disconnect mid-match: 30-second grace using `resumeToken` (HMAC of `matchId + socketId + secret`) emitted at `match:start`.
- After the grace, the absent player auto-concedes (`match:end` with `reason: "disconnect"`).
- Lobby presence is purely tied to live socket — disconnect frees the nickname immediately.

---

## 4. Game Logic Engine

The engine is the **only** module that encodes Schafkopf rules. Pure functional API; same module powers the server-authoritative loop and the AI search.

```ts
// packages/engine/src/index.ts — signatures only
export function createDeck(seed: string): Card[];
export function dealHand(state: GameState, seed: string): GameState;
export function legalMoves(state: GameState, playerId: string): Card[];
export function applyMove(state: GameState, playerId: string, cardId: string): GameState;
export function evaluateTrick(trick: Trick, trumpSuit: Suit): Trick;
export function resolveHand(state: GameState): { state: GameState; result: HandResult };
export function isMatchOver(state: GameState): boolean;
```

### 4.1 Card Values

| Rank | A  | 10 | K | O | U | 9 | 8 | 7 |
| ---- | -- | -- | - | - | - | - | - | - |
| Pts  | 11 | 10 | 4 | 3 | 2 | 0 | 0 | 0 |

Sum across deck = 120.

### 4.2 Trumps & Strength Ordering

**Trumps** (in a hand with declared trump suit `T`):

1. All **Obers** (4 cards) — strongest tier.
2. All **Unters** (4 cards) — next tier.
3. All cards of suit `T` that are *not* Ober/Unter — bottom tier.

Suit precedence within Obers & Unters (high → low): **Eichel > Gras > Herz > Schellen**.

Non-Ober/Unter trump-suit order: **A > 10 > K > 9 > 8 > 7**.

**Non-trump suits** (any other suit `S`): **A > 10 > K > 9 > 8 > 7**. Obers and Unters are *never* part of a non-trump suit — they are always trumps.

### 4.3 Trick Resolution

Given `Trick` with two `plays` and the hand's `trumpSuit`:

1. If any played card is a trump → highest trump wins.
2. Else → highest card *of the led suit* wins.
3. Off-suit non-trump cards cannot win.

`pointsWon = sum(plays[].card.points)`.

### 4.4 Follow-suit Rule (1v1 Stock-draw Variant)

**Phase 1 — stock not empty (tricks 1–8):**

- No follow-suit obligation. Any legal card is playable.
- After the trick resolves, **winner draws first**, then loser. Each draws **1** from the `stock`.

**Phase 2 — stock empty (final 8 tricks):**

- Standard Schafkopf follow-suit:
  - If led card is a trump → must play a trump if able.
  - If led card is non-trump suit `S` → must follow suit `S` if able.
  - Else play any card.

This yields ~16 tricks per hand with the first 8 emphasizing tempo/setup and the last 8 emphasizing commitment — the Hearthstone-ish pacing curve.

### 4.5 Hand Lifecycle

1. **Deal:** 8 cards each; remaining 16 form `stock`.
2. **Declare:** declarer picks `trumpSuit`. Hand 1 declarer = coin-flip via `rngSeed`. Subsequent hands alternate.
3. **Play:** turns alternate; leader of next trick = winner of previous.
4. **Resolve:** when both hands and stock are empty, sum `pointsByPlayer`; emit `HandResult`.

### 4.6 Damage Translation

```ts
const delta = Math.abs(pointsP1 - pointsP2);
const loserId = pointsP1 < pointsP2 ? P1.id : P2.id;
state.hp[loserId] -= delta;
if (state.hp[loserId] <= 0) state.winnerId = otherPlayer.id;
```

Tie (60–60) → 0 damage, declarer keeps button. Single decisive hand can deal up to 120 damage; expected hand-deltas of 5–40 → matches resolve in 1–4 hands.

### 4.7 The Shade (AI)

Stateless heuristic, evaluated each turn against `legalMoves(state, aiId)`:

1. **Leading:** in early hand, lead lowest-point side-suit card to probe; in late hand with trumps remaining, lead highest trump to drain.
2. **Following with a winning option:** play the *lowest* card that wins, unless current trick value < `4` — then dump the lowest legal card.
3. **Following with no winning option:** dump lowest-point legal card (preserve Aces/Tens).
4. **Trump declaration:** pick the suit maximizing `sum(card.points) + 5 * count(Obers) + 3 * count(Unters) + count(trump-suit cards)`.
5. **Determinism:** AI consumes the match `rngSeed`; ties resolved by `card.id` lexical order for reproducible tests.

---

## 5. Directory Structure

```
sheepshead/
├── AGENTS.md                       # root: stack, commands, conventions, links
├── architecture.md                 # this blueprint
├── delegation.md                   # Phase 2 sub-agent prompts (generated next)
├── README.md                       # human quick start
├── Makefile                        # up / down / test / logs / seed
├── docker-compose.yml
├── Vagrantfile                     # alternate Ubuntu 24.04 VM
├── .editorconfig
├── .gitignore
├── package.json                    # pnpm workspaces root
├── pnpm-workspace.yaml
├── tsconfig.base.json
│
├── infra/
│   ├── AGENTS.md
│   ├── api.Dockerfile
│   ├── web.Dockerfile
│   ├── nginx.conf
│   └── provision.sh                # used by Vagrant
│
├── packages/
│   ├── shared/                     # types + protocol constants
│   │   ├── AGENTS.md
│   │   ├── src/types.ts
│   │   ├── src/events.ts
│   │   └── package.json
│   │
│   ├── engine/                     # PURE: no I/O, no socket
│   │   ├── AGENTS.md
│   │   ├── src/deck.ts
│   │   ├── src/rules.ts            # legalMoves, evaluateTrick
│   │   ├── src/state.ts            # applyMove, resolveHand
│   │   ├── src/ai/shade.ts
│   │   ├── src/rng.ts              # seeded PRNG
│   │   ├── test/engine.spec.ts
│   │   └── package.json
│   │
│   ├── backend/
│   │   ├── AGENTS.md
│   │   ├── src/server.ts
│   │   ├── src/lobby/LobbyManager.ts
│   │   ├── src/match/GameManager.ts
│   │   ├── src/sockets/handlers.ts
│   │   ├── src/persistence/sqlite.ts
│   │   ├── test/lobby.spec.ts
│   │   └── package.json
│   │
│   └── frontend/
│       ├── AGENTS.md
│       ├── index.html
│       ├── vite.config.ts
│       ├── src/main.tsx
│       ├── src/app/Router.tsx
│       ├── src/screens/Login.tsx
│       ├── src/screens/Tavern.tsx
│       ├── src/screens/Match.tsx
│       ├── src/components/Card.tsx
│       ├── src/components/Hand.tsx
│       ├── src/components/TrickArea.tsx
│       ├── src/components/HpBar.tsx
│       ├── src/store/socket.ts
│       ├── src/styles/pixel.css
│       └── src/assets/sprites/
│
└── scripts/
    ├── dev.sh
    └── seed-ai-bench.ts            # AI-vs-AI matches for engine validation
```

---

## 6. Cross-cutting Concerns

- **Logging.** `pino` on the backend with structured JSON; frontend uses `console` wrapped behind a tiny `log.ts` that no-ops in production.
- **Errors.** All socket errors carry a stable `code` string (`E_NICK_TAKEN`, `E_ILLEGAL_MOVE`, `E_NOT_YOUR_TURN`, `E_MATCH_NOT_FOUND`).
- **Time.** Server `Date.now()` is authoritative; client uses `ping` RTT to estimate skew for animation timing only.
- **Testing.**
  - `engine/`: unit tests (Vitest) covering trump ordering, follow-suit, trick resolution, hand resolution, AI determinism.
  - `backend/`: integration tests (Vitest + `socket.io-client` headless) covering join/challenge/match lifecycle.
  - `frontend/`: component tests (Vitest + Testing Library) for `Card`, `Hand`, `TrickArea`.
- **Style.** ESLint + Prettier, single config at repo root, enforced via `pnpm lint` and `pnpm test`.
- **Security.** Nickname regex prevents header injection; HMAC `resumeToken`; rate-limit `chat:say` (5 msg / 5 s); no eval; no user input ever fed to `innerHTML`.

---

## 7. Locked Decisions

| ID | Decision                | Locked value                                                                |
| -- | ----------------------- | --------------------------------------------------------------------------- |
| D1 | Frontend framework      | React 18 + Vite + TypeScript                                                |
| D2 | 1v1 hand-draw rule      | Stock-draw: 8-card hands + 16-card stock; follow-suit only when stock empty |
| D3 | Local-host primary      | Docker Compose (`make up`); Vagrantfile ships as alternate                  |
| D4 | Persistence             | SQLite via `better-sqlite3` (match history only); lobby in-memory           |
| D5 | Nickname lifetime       | Ephemeral — freed on disconnect                                             |
