#!/usr/bin/env bash
# View DBSentinel application logs (supports optional service filter and -f/--follow).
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

FOLLOW=false
TAIL_LINES="150"
SERVICE=""

usage() {
    cat <<'EOF'
Usage: ./logs.sh [OPTIONS] [SERVICE]

Services: mongodb, backend, frontend, nginx (default: all)
Options:
  -f, --follow       Follow log output continuously
  -n, --tail LINES   Number of lines to show from the end (default: 150)
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        -f|--follow)
            FOLLOW=true
            shift
            ;;
        -n|--tail)
            TAIL_LINES="${2:-150}"
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        mongodb|backend|frontend|nginx)
            SERVICE="$1"
            shift
            ;;
        *)
            printf '[ERROR] Unknown argument or service: %s\n' "$1" >&2
            usage >&2
            exit 1
            ;;
    esac
done

ARGS=(-f "$SCRIPT_DIR/docker-compose.yml" logs --tail="$TAIL_LINES")
if [[ "$FOLLOW" == "true" ]]; then
    ARGS+=(-f)
fi
if [[ -n "$SERVICE" ]]; then
    ARGS+=("$SERVICE")
fi

exec "${COMPOSE_CMD[@]}" "${ARGS[@]}"
