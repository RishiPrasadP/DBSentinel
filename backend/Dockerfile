# Multi-stage production Dockerfile for DBSentinel Backend
FROM python:3.13-slim AS builder

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

# Production runtime stage
FROM python:3.13-slim

WORKDIR /app

# Create dedicated non-root service user and persistent log/cert directories
RUN groupadd -r dbsentinel && useradd -r -g dbsentinel -u 10001 -d /app -s /sbin/nologin dbsentinel \
    && mkdir -p /app/backend /var/log/dbsentinel /var/lib/dbsentinel /etc/dbsentinel/certs \
    && chown -R dbsentinel:dbsentinel /app /var/log/dbsentinel /var/lib/dbsentinel \
    && chmod 0750 /var/log/dbsentinel /var/lib/dbsentinel

COPY --from=builder /install /usr/local
COPY --chown=dbsentinel:dbsentinel app /app/backend/app
RUN touch /app/backend/__init__.py && chown dbsentinel:dbsentinel /app/backend/__init__.py

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONPATH=/app

USER dbsentinel

EXPOSE 8000

STOPSIGNAL SIGTERM

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4)" || exit 1

CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*", "--timeout-graceful-shutdown", "15"]
