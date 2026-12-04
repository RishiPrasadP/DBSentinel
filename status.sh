#!/usr/bin/env bash
# Display DBSentinel container status, health state, and configured internal endpoint (no secrets).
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

read_env_var() {
    local key="$1"
    local env_file="$SCRIPT_DIR/.env"
    [[ -f "$env_file" ]] || return 0
    local line val
    line="$(grep -E "^[[:space:]]*${key}=" "$env_file" | tail -n 1 || true)"
    [[ -n "$line" ]] || return 0
    val="${line#*=}"
    val="${val%$'\r'}"
    val="${val%\"}" ; val="${val#\"}"
    val="${val%\'}" ; val="${val#\'}"
    printf '%s' "$val"
}

host="$(read_env_var DBSENTINEL_HOST)"
port="$(read_env_var DBSENTINEL_PORT)"
https_enabled="$(read_env_var HTTPS_ENABLED)"
allowed_nets="$(read_env_var ALLOWED_NETWORKS)"

host="${host:-127.0.0.1}"
port="${port:-8443}"
https_enabled="$(printf '%s' "${https_enabled:-true}" | tr '[:upper:]' '[:lower:]')"
allowed_nets="${allowed_nets:-127.0.0.1/32}"

scheme="https"
if [[ "$https_enabled" != "true" ]] && [[ "$https_enabled" != "1" ]] && [[ "$https_enabled" != "yes" ]]; then
    scheme="http"
fi

printf '====================================================================\n'
printf ' DBSentinel Deployment Status\n'
printf '====================================================================\n'
printf ' Configured Endpoint : %s://%s:%s\n' "$scheme" "$host" "$port"
printf ' Allowed Networks    : %s\n' "$allowed_nets"
printf '====================================================================\n\n'

"${COMPOSE_CMD[@]}" -f "$SCRIPT_DIR/docker-compose.yml" ps

printf '\nService Health Details:\n'
for svc in mongodb backend frontend nginx; do
    cid="$("${COMPOSE_CMD[@]}" -f "$SCRIPT_DIR/docker-compose.yml" ps -q "$svc" 2>/dev/null || true)"
    if [[ -z "$cid" ]]; then
        printf '  - %-10s : not created\n' "$svc"
        continue
    fi
    health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "unknown")"
    printf '  - %-10s : %s\n' "$svc" "$health"
done
