# AGENTS.md — `packages/shared/`

Scope: TypeScript types and protocol constants shared between **every** other package. The shape of the wire protocol and the shape of game data live here and nowhere else.

## Rules

- **Pure types + constants only.** No runtime logic, no I/O, no dependencies beyond TypeScript itself.
- **Zero runtime deps.** `package.json` must have an empty (or near-empty) `dependencies` block.
- **Breaking changes ripple.** Any change here is, by definition, a coordinated change across `engine`, `backend`, and `frontend`. Flag it explicitly in the PR.
- Event name constants live in `src/events.ts` and are imported by both sides — never hardcode an event string in a handler.
- Types live in `src/types.ts` and mirror the definitions in `architecture.md` §2.

## Public entry

`src/index.ts` re-exports everything. Other packages import via:

```ts
import { Card, Suit, EVENTS, LobbyState } from "@sheepshead/shared";
```

## Tests

Type-only package — no Vitest suite needed. A `tsc --noEmit` typecheck is sufficient.

## Out of scope

- Game rules (those live in `packages/engine`).
- Socket handler implementations (those live in `packages/backend`).
- UI types specific to a single screen (those live in `packages/frontend`).
