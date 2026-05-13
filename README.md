# The Sheep's Head

A browser-based, 1v1, grim-dark 16-bit pixel-art card-battler.
Schafkopf-style trick-taking → score-delta becomes HP damage → 30 HP knockout.

## Quick start

```bash
make up           # boots web (:8080) + api (:3001) via Docker Compose
# open http://localhost:8080
make logs         # tail container logs
make down         # stop everything
make test         # run all package test suites
```

Vagrant alternative (full Ubuntu 24.04 VM): `vagrant up` then open `http://localhost:8080` on the host.

## What's where

- [`architecture.md`](architecture.md) — the technical blueprint.
- [`AGENTS.md`](AGENTS.md) — guidance for any coding agent working in this repo (per the [agents.md](https://agents.md) standard).
- [`delegation.md`](delegation.md) — Phase 2 sub-agent task prompts.
- `packages/shared` — wire types and event constants.
- `packages/engine` — pure Schafkopf rules + The Shade AI.
- `packages/backend` — Node.js + Socket.io game host.
- `packages/frontend` — React + Vite pixel-art client.
- `infra/` — Docker, Vagrant, nginx, provisioning.

## Status

Phase 1 (blueprint) complete. Phase 2 (implementation) is delegated to per-module agents as described in [`delegation.md`](delegation.md).
