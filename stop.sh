#!/usr/bin/env bash
# Safely stop DBSentinel containers while preserving all persistent volumes and data.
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

printf '[INFO]  Stopping DBSentinel containers (persistent data volumes will be preserved)...\n'
"${COMPOSE_CMD[@]}" -f "$SCRIPT_DIR/docker-compose.yml" down
printf '[INFO]  DBSentinel stopped cleanly. Data volumes remain intact.\n'
