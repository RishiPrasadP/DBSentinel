# Multi-stage production Dockerfile for DBSentinel Frontend
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# Relative API base path routes cleanly through the internal Nginx reverse proxy
# without embedding backend hostnames, IPs, or secrets in client JS bundles.
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build

# Unprivileged static production server (never runs Vite dev server)
FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY nginx-static.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080

STOPSIGNAL SIGQUIT

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
