# AGENTS.md — `infra/`

Scope: Docker, Vagrant, nginx config, provisioning scripts. Anything that decides *how the app runs on a machine*.

## Rules

- Target OS inside the VM/container: **Ubuntu 24.04 LTS**.
- The single source of truth for "how do I run this locally" is the root `Makefile`. Keep `make up` working.
- Default ports: `8080` (web/nginx), `3001` (api). If you change them, also update the root `AGENTS.md`, `architecture.md`, and frontend's `vite.config.ts` env defaults.
- Dockerfiles must be multi-stage and produce slim final images (`node:22-slim` base for api, `nginx:alpine` for web).
- No secrets in committed files. `SESSION_SECRET` is read from `.env` (gitignored). Provide `.env.example`.
- `Vagrantfile` provisions Ubuntu 24.04 + Docker via `infra/provision.sh` and then runs `make up` inside the VM. Forward ports `8080` and `3001` to host.
- Healthcheck: `GET /healthz` on the api container must return 200 within 30s of start.

## What lives here

- `api.Dockerfile` — builds `packages/backend` + `packages/engine` + `packages/shared`.
- `web.Dockerfile` — builds `packages/frontend` static bundle, served via nginx.
- `nginx.conf` — serves static, proxies `/socket.io` to the api container.
- `provision.sh` — apt-update, install Docker + compose plugin, clone-equivalent setup.

## Out of scope

- Application code. Never edit anything under `packages/`.
- CI workflows (those live under `.github/workflows/` once we add them — a future agent's job).
