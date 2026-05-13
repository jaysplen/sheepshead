# AGENTS.md — `packages/frontend/`

Scope: the React + Vite client. Three screens (Login → Tavern → Match), pixel-art rendering, animation, and the socket store.

## Hard rules

- **No backend imports.** This package may only import from `@sheepshead/shared` and `socket.io-client`. Never reach for `better-sqlite3`, `express`, or backend internals.
- **Server is truth.** Optimistic updates are allowed for animations only — always reconcile to `match:state` payloads.
- **Pixel-art correctness:**
  - `image-rendering: pixelated;` on every sprite container.
  - Integer scaling factors only (1×, 2×, 3×, 4×). Never fractional.
  - Sprites authored at native resolution (16×16 or 32×32); CSS scales up.
- **Palette discipline.** The grim-dark palette lives in `src/styles/pixel.css` as CSS variables: `--ink`, `--ash`, `--blood`, `--brass`, `--bone`, `--gaslamp`. Never hardcode hex values in components.
- **Accessibility minimum:** keyboard navigation works for nickname entry, lobby user list, and card selection. Cards are buttons, not divs.

## Layout

- `src/main.tsx` — entry point.
- `src/app/Router.tsx` — three routes: `/`, `/tavern`, `/match/:id`.
- `src/screens/Login.tsx` — nickname entry; emits `lobby:join`.
- `src/screens/Tavern.tsx` — user list, challenge buttons, "Play The Shade" button, incoming-challenge modal.
- `src/screens/Match.tsx` — board: opponent area, trick area, own hand, HP bars, turn indicator, trump declaration UI.
- `src/components/` — `Card`, `Hand`, `TrickArea`, `HpBar`, `TrumpPicker`, `ChallengeModal`.
- `src/store/socket.ts` — Zustand store that wraps a single `socket.io-client` instance. UI components subscribe to slices.
- `src/styles/pixel.css` — global pixel-art CSS variables and helpers.
- `src/assets/sprites/` — PNG sprites, organized by category (`cards/`, `ui/`, `effects/`).

## State management

- One Zustand store. Slices: `connection`, `lobby`, `match`, `chat`.
- Components never call `socket.emit` directly — they call store actions, which emit and manage optimistic state.
- Incoming events are dispatched into the store via a single subscriber in `src/store/socket.ts`.

## Tests

- Vitest + Testing Library.
- Mock the socket store; do not stand up a real `socket.io-client`.
- Cover: nickname validation, card click → action dispatched, HP bar renders correctly, illegal-card click is suppressed.

## Out of scope

- Server-side validation duplication (server is the source of truth; don't re-implement rules client-side).
- Persistence.
