#!/usr/bin/env bash
set -euo pipefail
API_PORT="${HOST_API_PORT:-3001}"
WEB_PORT="${HOST_WEB_PORT:-8080}"
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/healthz" >/dev/null 2>&1 \
    && curl -fsS -o /dev/null "http://127.0.0.1:${WEB_PORT}/" 2>/dev/null; then
    echo "stack ready (api ${API_PORT}, web ${WEB_PORT})"
    exit 0
  fi
  sleep 2
done
echo "wait-for-health: timeout waiting for api:${API_PORT} and web:${WEB_PORT}" >&2
exit 1
