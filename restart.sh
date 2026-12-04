#!/usr/bin/env bash
# Safely restart DBSentinel services and verify health.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD=(docker-compose)
else
    printf '[ERROR] Docker Compose is not available.\n' >&2
    exit 1
fi

if [[ ! -f "$SCRIPT_DIR/.env" ]]; then
    printf '[ERROR] Missing .env file in %s.\n' "$SCRIPT_DIR" >&2
    exit 1
fi

printf '[INFO]  Restarting DBSentinel services...\n'
"${COMPOSE_CMD[@]}" -f "$SCRIPT_DIR/docker-compose.yml" restart

printf '[INFO]  Waiting for services to report healthy...\n'
sleep 5
"$SCRIPT_DIR/status.sh"
