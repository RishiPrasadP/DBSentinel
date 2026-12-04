#!/bin/sh
set -eu

HTTPS_ENABLED_NORM="$(printf '%s' "${HTTPS_ENABLED:-true}" | tr '[:upper:]' '[:lower:]')"
ALLOWED_NETS="${ALLOWED_NETWORKS:-127.0.0.1/32}"
BACKEND_URL="${BACKEND_INTERNAL_URL:-http://backend:8000}"
PRIMARY_PORT="${DBSENTINEL_PORT:-8443}"

mkdir -p /etc/nginx/conf.d

# 1. Generate client network allowlist from ALLOWED_NETWORKS
ALLOW_CONF="/etc/nginx/conf.d/00-allowed-networks.conf"
: > "$ALLOW_CONF"
OLD_IFS="$IFS"
IFS=','
for raw_cidr in $ALLOWED_NETS; do
    cidr="$(printf '%s' "$raw_cidr" | tr -d '[:space:]')"
    if [ -n "$cidr" ]; then
        case "$cidr" in
            *[!0-9a-fA-F.:/]*)
                echo "[DBSentinel Nginx] ERROR: Invalid characters in ALLOWED_NETWORKS entry '${cidr}'." >&2
                exit 1
                ;;
        esac
        printf 'allow %s;\n' "$cidr" >> "$ALLOW_CONF"
    fi
done
IFS="$OLD_IFS"
if [ ! -s "$ALLOW_CONF" ]; then
    echo "[DBSentinel Nginx] ERROR: ALLOWED_NETWORKS resolved to an empty allowlist." >&2
    exit 1
fi
printf 'deny all;\n' >> "$ALLOW_CONF"

# 2. Generate HTTP or HTTPS reverse-proxy server configuration
DEFAULT_CONF="/etc/nginx/conf.d/default.conf"

if [ "$HTTPS_ENABLED_NORM" = "true" ] || [ "$HTTPS_ENABLED_NORM" = "1" ] || [ "$HTTPS_ENABLED_NORM" = "yes" ]; then
    if [ ! -f /etc/nginx/certs/server.crt ] || [ ! -f /etc/nginx/certs/server.key ]; then
        echo "[DBSentinel Nginx] ERROR: HTTPS_ENABLED=true but /etc/nginx/certs/server.crt or server.key is missing." >&2
        exit 1
    fi

    TRUSTED_CA_DIRECTIVE=""
    if [ -f /etc/nginx/certs/ca.crt ]; then
        TRUSTED_CA_DIRECTIVE="ssl_trusted_certificate /etc/nginx/certs/ca.crt;"
    fi

    cat > "$DEFAULT_CONF" <<EOF
# HTTP listener: local healthcheck + strict redirect to HTTPS
server {
    listen 8080;
    server_name _;

    location = /nginx-health {
        allow 127.0.0.1;
        deny all;
        access_log off;
        add_header Content-Type text/plain;
        return 200 "ok\n";
    }

    location / {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        return 301 https://\$host:${PRIMARY_PORT}\$request_uri;
    }
}

# Primary HTTPS reverse proxy listener
server {
    listen 8443 ssl;
    http2 on;
    server_name _;

    ssl_certificate     /etc/nginx/certs/server.crt;
    ssl_certificate_key /etc/nginx/certs/server.key;
    ${TRUSTED_CA_DIRECTIVE}

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
    ssl_prefer_server_ciphers off;
    ssl_session_timeout 1d;
    ssl_session_cache shared:SSL:10m;
    ssl_session_tickets off;

    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'self';" always;

    # Backend API reverse proxy
    location /api/ {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        proxy_pass ${BACKEND_URL};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 10s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }

    # WebSocket telemetry stream proxy
    location ~ ^(/api/v1)?/ws$ {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        proxy_pass ${BACKEND_URL};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$connection_upgrade;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 3600s;
    }

    # Frontend SPA static application
    location / {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        proxy_pass http://frontend:8080;
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
else
    # Isolated HTTP-only mode for development/testing environments
    cat > "$DEFAULT_CONF" <<EOF
# Internal container healthcheck listener
server {
    listen 8080;
    server_name _;

    location = /nginx-health {
        allow 127.0.0.1;
        deny all;
        access_log off;
        add_header Content-Type text/plain;
        return 200 "ok\n";
    }

    location / {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        return 301 http://\$host:${PRIMARY_PORT}\$request_uri;
    }
}

# HTTP-only reverse proxy (for isolated dev/test only)
server {
    listen 8443;
    server_name _;

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'self';" always;

    location /api/ {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        proxy_pass ${BACKEND_URL};
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 10s;
        proxy_read_timeout 60s;
        proxy_send_timeout 60s;
    }

    location ~ ^(/api/v1)?/ws$ {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        proxy_pass ${BACKEND_URL};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$connection_upgrade;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 3600s;
    }

    location / {
        include /etc/nginx/conf.d/00-allowed-networks.conf;
        proxy_pass http://frontend:8080;
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
fi

nginx -t
exec nginx -g "daemon off;"
