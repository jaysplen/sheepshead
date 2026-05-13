# AGENTS.md — `packages/engine/`

Scope: the canonical implementation of Schafkopf-style rules, the AI ("The Shade"), and a seeded PRNG. This is the only module that knows how the game is played.

## Hard rules

- **Purity.** No imports from `socket.io`, `express`, `react`, `fs`, `path`, `os`, `better-sqlite3`, or any DOM/Node-runtime API. If you find yourself needing one, you are in the wrong package.
- **Determinism.** Every randomized operation takes a seed and routes through `src/rng.ts`. Tie-breaks resolve by `card.id` lexical order.
- **Immutability.** Engine functions return new state; they never mutate inputs.
- **No throws for game logic.** Illegal moves return an error result; callers decide what to do.

## Public API (signatures locked in `architecture.md` §4)

```ts
export function createDeck(seed: string): Card[];
export function dealHand(state: GameState, seed: string): GameState;
export function legalMoves(state: GameState, playerId: string): Card[];
export function applyMove(state: GameState, playerId: string, cardId: string): GameState;
export function evaluateTrick(trick: Trick, trumpSuit: Suit): Trick;
export function resolveHand(state: GameState): { state: GameState; result: HandResult };
export function isMatchOver(state: GameState): boolean;
```

Plus `src/ai/shade.ts`:

```ts
export function chooseMove(state: GameState, aiId: string): Card;
export function chooseTrump(hand: Card[]): Suit;
```

## Card values (cheat sheet)

| Rank | A  | 10 | K | O | U | 9 | 8 | 7 |
| ---- | -- | -- | - | - | - | - | - | - |
| Pts  | 11 | 10 | 4 | 3 | 2 | 0 | 0 | 0 |

Trump tiers (high → low): Obers (Eichel > Gras > Herz > Schellen) → Unters (same suit order) → trump-suit non-Ober/Unter (A > 10 > K > 9 > 8 > 7).

## Stock-draw 1v1 variant (locked decision D2)

- 8 cards each, 16 in `stock`.
- While `stock.length > 0`: no follow-suit obligation; after each trick, winner draws first, then loser, each draws 1.
- When `stock.length === 0`: standard Schafkopf follow-suit applies (must follow led suit if able; trump-led requires trump if able).

## Tests

- Vitest. Coverage targets: rules ≥95%, AI ≥80%.
- `test/engine.spec.ts` is the canonical suite; add files there or under `test/`.
- Run AI-vs-AI bench via `pnpm run bench` (calls `scripts/seed-ai-bench.ts`) to check for crashes across 1000 seeded matches before merging.

## Out of scope

- Networking, persistence, UI.
- Match orchestration / pairing (lives in `packages/backend`).
