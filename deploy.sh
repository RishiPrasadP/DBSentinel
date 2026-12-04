#!/usr/bin/env bash
# DBSentinel Organization Private Deployment Script (Mode 2)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

ENV_FILE="$SCRIPT_DIR/.env"
COMPOSE_FILE="$SCRIPT_DIR/docker-compose.yml"

log_info()  { printf '[INFO]  %s\n' "$*"; }
log_warn()  { printf '[WARN]  %s\n' "$*" >&2; }
log_error() { printf '[ERROR] %s\n' "$*" >&2; }

detect_compose() {
    if docker compose version >/dev/null 2>&1; then
        COMPOSE_CMD=(docker compose)
    elif command -v docker-compose >/dev/null 2>&1; then
        COMPOSE_CMD=(docker-compose)
    else
        log_error "Docker Compose is not installed. Install Docker Compose v2 plugin or docker-compose."
        exit 1
    fi
}

# Read a single key from .env without evaluating shell substitutions or printing secrets
read_env_var() {
    local key="$1"
    local line val
    line="$(grep -E "^[[:space:]]*${key}=" "$ENV_FILE" | tail -n 1 || true)"
    if [[ -z "$line" ]]; then
        printf ''
        return
    fi
    val="${line#*=}"
    val="${val%$'\r'}"
    # Strip matching surrounding single or double quotes
    if [[ "$val" =~ ^\"(.*)\"$ ]]; then
        val="${BASH_REMATCH[1]}"
    elif [[ "$val" =~ ^\'(.*)\'$ ]]; then
        val="${BASH_REMATCH[1]}"
    fi
    printf '%s' "$val"
}

validate_port() {
    local name="$1"
    local val="$2"
    if [[ ! "$val" =~ ^[0-9]+$ ]] || (( val < 1 || val > 65535 )); then
        log_error "${name} must be a valid TCP port between 1 and 65535 (got '${val}')."
        exit 1
    fi
}

validate_cidrs() {
    local cidrs="$1"
    if [[ -z "${cidrs// /}" ]]; then
        log_error "ALLOWED_NETWORKS cannot be empty. Use '127.0.0.1/32' for localhost-only or private LAN/VPN CIDRs."
        exit 1
    fi

    if command -v python3 >/dev/null 2>&1; then
        python3 - "$cidrs" <<'PY'
import ipaddress, sys
raw = sys.argv[1]
entries = [x.strip() for x in raw.split(",") if x.strip()]
if not entries:
    print("ALLOWED_NETWORKS must contain at least one CIDR entry.", file=sys.stderr)
    sys.exit(1)
for entry in entries:
    try:
        ipaddress.ip_network(entry, strict=False)
    except ValueError as exc:
        print(f"Invalid CIDR in ALLOWED_NETWORKS ('{entry}'): {exc}", file=sys.stderr)
        sys.exit(1)
PY
    else
        local IFS=','
        for entry in $cidrs; do
            entry="$(printf '%s' "$entry" | tr -d '[:space:]')"
            if [[ ! "$entry" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}(/[0-9]{1,2})?$ ]] && [[ ! "$entry" =~ : ]]; then
                log_error "Invalid CIDR entry in ALLOWED_NETWORKS: '${entry}'"
                exit 1
            fi
        done
    fi
}

print_troubleshooting() {
    cat <<'EOF'

Troubleshooting & Administration Commands:
  - Check service status & health : ./status.sh
  - Inspect service logs          : ./logs.sh -f
  - Restart services safely       : ./restart.sh
  - Stop services (keeps data)    : ./stop.sh
  - Create initial SuperAdmin     : docker compose exec backend python3 -m backend.app.cli bootstrap-admin
  - Validate compose config       : docker compose config -q
EOF
}

main() {
    log_info "Starting DBSentinel organization deployment checks..."

    # 1. Verify Docker installation & daemon
    if ! command -v docker >/dev/null 2>&1; then
        log_error "Docker is not installed. Please install Docker Engine before deploying DBSentinel."
        exit 1
    fi
    if ! docker info >/dev/null 2>&1; then
        log_error "Docker daemon is not running or current user lacks permission to access the Docker socket."
        exit 1
    fi

    # 2. Verify Docker Compose availability
    detect_compose
    if [[ ! -f "$COMPOSE_FILE" ]]; then
        log_error "Missing docker-compose.yml in ${SCRIPT_DIR}."
        exit 1
    fi

    # 3. Check required environment configuration
    if [[ ! -f "$ENV_FILE" ]]; then
        log_error "Missing .env file. Copy .env.example to .env and configure your organization settings:"
        log_error "  cp .env.example .env && chmod 600 .env"
        exit 1
    fi
    if command -v python3 >/dev/null 2>&1; then
        local env_mode_bits
        env_mode_bits="$(python3 -c 'import os,sys; print(os.stat(sys.argv[1]).st_mode & 0o077)' "$ENV_FILE" 2>/dev/null || echo 0)"
        if (( env_mode_bits & 7 )); then
            log_warn ".env is accessible to other system users. Restrict permissions with: chmod 600 .env"
        fi
    fi

    # 4. Validate required configuration values (never print secrets)
    local app_env env_mode host port http_port allowed_nets backend_url https_enabled
    local jwt_secret enc_key mongo_user mongo_pass mongo_url allow_pub_reg

    app_env="$(read_env_var APP_ENV)"
    env_mode="$(read_env_var ENV)"
    host="$(read_env_var DBSENTINEL_HOST)"
    port="$(read_env_var DBSENTINEL_PORT)"
    http_port="$(read_env_var DBSENTINEL_HTTP_PORT)"
    allowed_nets="$(read_env_var ALLOWED_NETWORKS)"
    backend_url="$(read_env_var BACKEND_INTERNAL_URL)"
    https_enabled="$(read_env_var HTTPS_ENABLED)"
    jwt_secret="$(read_env_var JWT_SECRET_KEY)"
    enc_key="$(read_env_var CREDENTIAL_ENCRYPTION_KEY)"
    mongo_user="$(read_env_var MONGO_ROOT_USER)"
    mongo_pass="$(read_env_var MONGO_ROOT_PASSWORD)"
    mongo_url="$(read_env_var MONGODB_URL)"
    allow_pub_reg="$(read_env_var ALLOW_PUBLIC_REGISTRATION)"

    host="${host:-127.0.0.1}"
    port="${port:-8443}"
    http_port="${http_port:-8080}"
    backend_url="${backend_url:-http://backend:8000}"
    https_enabled="$(printf '%s' "${https_enabled:-true}" | tr '[:upper:]' '[:lower:]')"
    allow_pub_reg="$(printf '%s' "${allow_pub_reg:-false}" | tr '[:upper:]' '[:lower:]')"

    if [[ "$app_env" != "production" ]] && [[ "$env_mode" != "production" ]]; then
        log_warn "APP_ENV/ENV is not set to 'production'. Production deployment should set APP_ENV=production and ENV=production."
    fi

    if [[ "$host" == "0.0.0.0" ]] || [[ "$host" == "::" ]]; then
        log_warn "DBSENTINEL_HOST is set to '${host}'. Prefer binding to a specific private LAN/VPN IP, or ensure host firewall rules strictly limit access."
    fi

    validate_port "DBSENTINEL_PORT" "$port"
    validate_port "DBSENTINEL_HTTP_PORT" "$http_port"
    if [[ "$port" == "$http_port" ]]; then
        log_error "DBSENTINEL_PORT and DBSENTINEL_HTTP_PORT cannot use the same port (${port})."
        exit 1
    fi

    validate_cidrs "$allowed_nets"

    if [[ ! "$backend_url" =~ ^https?:// ]]; then
        log_error "BACKEND_INTERNAL_URL must be an internal HTTP/HTTPS URL (e.g., http://backend:8000)."
        exit 1
    fi

    if [[ -z "$jwt_secret" ]] || [[ "$jwt_secret" == CHANGE_ME* ]] || \
       [[ "$jwt_secret" == "dbsentinel_super_secret_master_key_2026_enterprise_observability_jwt" ]] || \
       (( ${#jwt_secret} < 32 )); then
        log_error "JWT_SECRET_KEY is missing, uses a placeholder/default value, or is shorter than 32 characters."
        log_error "Generate a strong key with: openssl rand -hex 32"
        exit 1
    fi

    if [[ -z "$enc_key" ]] || [[ "$enc_key" == CHANGE_ME* ]] || \
       [[ "$enc_key" == "uK2Hl9XqB7zN4vR8tY1wP3mE5jS0aF6cD8gI2oU4kLw=" ]]; then
        log_error "CREDENTIAL_ENCRYPTION_KEY is missing or uses a placeholder/default value."
        log_error "Generate a Fernet key with: python3 -c \"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\""
        exit 1
    fi

    if command -v python3 >/dev/null 2>&1; then
        if ! python3 - "$enc_key" <<'PY' >/dev/null 2>&1
import base64, sys
key = sys.argv[1].encode("utf-8")
raw = base64.urlsafe_b64decode(key)
assert len(raw) == 32
PY
        then
            log_error "CREDENTIAL_ENCRYPTION_KEY must be a valid 32-byte urlsafe base64 Fernet key."
            exit 1
        fi
    fi

    if [[ -z "$mongo_user" ]] || [[ -z "$mongo_pass" ]] || [[ "$mongo_pass" == CHANGE_ME* ]] || \
       [[ -z "$mongo_url" ]] || [[ "$mongo_url" == *CHANGE_ME* ]]; then
        log_error "MONGO_ROOT_USER, MONGO_ROOT_PASSWORD, and MONGODB_URL must be configured without placeholders in .env."
        exit 1
    fi

    if [[ "$allow_pub_reg" == "true" ]]; then
        log_warn "ALLOW_PUBLIC_REGISTRATION=true is enabled. Set ALLOW_PUBLIC_REGISTRATION=false for private organization deployments."
    fi

    # 5. Check HTTPS certificate configuration when HTTPS is enabled
    if [[ "$https_enabled" == "true" ]] || [[ "$https_enabled" == "1" ]] || [[ "$https_enabled" == "yes" ]]; then
        local cert_file="$SCRIPT_DIR/certs/server.crt"
        local key_file="$SCRIPT_DIR/certs/server.key"
        if [[ ! -s "$cert_file" ]] || [[ ! -s "$key_file" ]]; then
            log_error "HTTPS_ENABLED=true requires non-empty TLS files at:"
            log_error "  - ${cert_file}"
            log_error "  - ${key_file}"
            log_error "See DEPLOYMENT.md (Section 7) for internal CA or self-signed LAN certificate setup."
            exit 1
        fi
        if command -v python3 >/dev/null 2>&1; then
            local key_mode_bits
            key_mode_bits="$(python3 -c 'import os,sys; print(os.stat(sys.argv[1]).st_mode & 0o077)' "$key_file" 2>/dev/null || echo 0)"
            if (( key_mode_bits & 7 )); then
                log_error "TLS private key ${key_file} has insecure world-accessible permissions. Fix with: chmod 600 ${key_file}"
                exit 1
            elif (( key_mode_bits != 0 )); then
                log_warn "TLS private key ${key_file} has group permissions; recommend: chmod 600 ${key_file}"
            fi
        fi
        if command -v openssl >/dev/null 2>&1; then
            if ! openssl x509 -in "$cert_file" -noout >/dev/null 2>&1; then
                log_error "Invalid X.509 certificate at ${cert_file}."
                exit 1
            fi
            if ! openssl x509 -checkend 0 -noout -in "$cert_file" >/dev/null 2>&1; then
                log_error "TLS certificate at ${cert_file} is expired. Renew or replace it before deploying."
                exit 1
            fi
            if ! openssl x509 -checkend 2592000 -noout -in "$cert_file" >/dev/null 2>&1; then
                log_warn "TLS certificate at ${cert_file} will expire within 30 days."
            fi
            if ! openssl pkey -in "$key_file" -noout >/dev/null 2>&1; then
                log_error "Invalid or encrypted private key at ${key_file} (Nginx requires an unencrypted PEM key with restricted file permissions)."
                exit 1
            fi
            local cert_pub key_pub
            cert_pub="$(openssl x509 -in "$cert_file" -pubkey -noout 2>/dev/null | openssl sha256 2>/dev/null || true)"
            key_pub="$(openssl pkey -in "$key_file" -pubout 2>/dev/null | openssl sha256 2>/dev/null || true)"
            if [[ -n "$cert_pub" ]] && [[ -n "$key_pub" ]] && [[ "$cert_pub" != "$key_pub" ]]; then
                log_error "TLS certificate (${cert_file}) and private key (${key_file}) do not match."
                exit 1
            fi
        fi
    else
        log_warn "HTTPS_ENABLED=${https_enabled}: running in HTTP-only mode. Use ONLY in isolated dev/testing environments."
    fi

    # Validate compose configuration syntax
    log_info "Validating Docker Compose configuration..."
    "${COMPOSE_CMD[@]}" -f "$COMPOSE_FILE" config -q

    # 6. Build required images
    log_info "Building DBSentinel production container images..."
    "${COMPOSE_CMD[@]}" -f "$COMPOSE_FILE" build

    # 7. Start the application
    log_info "Starting DBSentinel services..."
    "${COMPOSE_CMD[@]}" -f "$COMPOSE_FILE" up -d --remove-orphans

    # 8. Run health checks
    log_info "Waiting for services to pass health checks..."
    local deadline=$((SECONDS + 90))
    local all_healthy=false
    while (( SECONDS < deadline )); do
        local unhealthy=0
        for svc in mongodb backend frontend nginx; do
            local cid status_str
            cid="$("${COMPOSE_CMD[@]}" -f "$COMPOSE_FILE" ps -q "$svc" 2>/dev/null || true)"
            if [[ -z "$cid" ]]; then
                unhealthy=1
                continue
            fi
            status_str="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "unknown")"
            if [[ "$status_str" != "healthy" ]] && [[ "$status_str" != "running" ]]; then
                unhealthy=1
            fi
        done
        if (( unhealthy == 0 )); then
            all_healthy=true
            break
        fi
        sleep 3
    done

    if [[ "$all_healthy" != "true" ]]; then
        log_error "One or more DBSentinel services failed to become healthy within 90s."
        "${COMPOSE_CMD[@]}" -f "$COMPOSE_FILE" ps
        print_troubleshooting
        exit 1
    fi

    # 9. Display internal access URL & summary
    local scheme="https"
    if [[ "$https_enabled" != "true" ]] && [[ "$https_enabled" != "1" ]] && [[ "$https_enabled" != "yes" ]]; then
        scheme="http"
    fi

    log_info "All DBSentinel services are healthy."
    printf '\n'
    printf '====================================================================\n'
    printf ' DBSentinel Deployment Ready\n'
    printf '====================================================================\n'
    printf ' Internal Access URL : %s://%s:%s\n' "$scheme" "$host" "$port"
    printf ' Allowed Networks    : %s\n' "$allowed_nets"
    printf ' Public Registration : %s\n' "$allow_pub_reg"
    printf '====================================================================\n'
    print_troubleshooting
}

main "$@"
