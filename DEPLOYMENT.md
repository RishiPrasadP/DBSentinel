# DBSentinel Organization Private Deployment Guide (Mode 2)

DBSentinel is designed to run entirely inside your organization's controlled infrastructure (on-premises server, private LAN, or corporate VPN) without public cloud hosting or public internet exposure.

---

## Architecture Overview

```text
Authorized Employee Browser (LAN / VPN / Localhost)
        │
        │  HTTPS (${DBSENTINEL_HOST}:${DBSENTINEL_PORT})
        ▼
┌────────────────────────────────────────────────────────┐
│ nginx (Reverse Proxy + TLS + CIDR Allowlist + Headers) │
└───────┬───────────────────────────────────────┬────────┘
        │                                       │
        ▼ (dbsentinel-app network)              ▼ (dbsentinel-app network)
┌───────────────────┐                   ┌────────────────────────────────┐
│ frontend (Static) │                   │ backend (FastAPI + Uvicorn)    │
│ Port 8080 (int.)  │                   │ Port 8000 (internal only)      │
└───────────────────┘                   └───┬────────────────────────┬───┘
                                            │                        │
                      dbsentinel-data       │                        │ Private LAN / VPN
                      (internal: true)      ▼                        ▼
                                  ┌──────────────────┐     ┌─────────────────────────┐
                                  │ mongodb (App DB) │     │ Organization Target DBs │
                                  │ Port 27017 (int) │     │ (PG / MySQL / Mongo/SQL)│
                                  └──────────────────┘     └─────────────────────────┘
```

- Only the `nginx` reverse proxy binds to `${DBSENTINEL_HOST}:${DBSENTINEL_PORT}` (and `${DBSENTINEL_HTTP_PORT}` for HTTP-to-HTTPS redirect).
- `backend`, `frontend`, and `mongodb` expose **zero** ports to the host or organization network.
- `mongodb` runs on an `internal: true` Docker bridge network (`dbsentinel-data`).

---

## 1. System Requirements

- **Operating System**: Linux server (Ubuntu 22.04/24.04 LTS, Debian 12, RHEL 9 / Rocky Linux 9) or internal VM.
- **CPU / RAM**: Minimum 2 vCPU, 4 GB RAM (4 vCPU / 8 GB RAM recommended for larger database fleets).
- **Disk**: 20 GB+ free storage for Docker images, MongoDB telemetry/audit persistence, and rotated logs.
- **Software**:
  - Docker Engine 24.0+
  - Docker Compose v2 (`docker compose`)
  - `openssl` (recommended for TLS certificate verification and secret generation)
  - `python3` (optional on host; used for CIDR/key pre-checks)

---

## 2. Docker Installation

### Ubuntu / Debian

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
```

### RHEL / Rocky Linux

```bash
sudo dnf -y install dnf-plugins-core
sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo
sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
```

Verify installation:

```bash
docker --version
docker compose version
```

---

## 3. Installation Procedure

1. Clone or extract DBSentinel onto your internal server:
   ```bash
   git clone <internal-repo-url> dbsentinel
   cd dbsentinel
   ```
2. Create the environment file from `.env.example` and restrict permissions:
   ```bash
   cp .env.example .env
   chmod 600 .env
   ```
3. Generate cryptographic secrets and configure `.env` (Section 4).
4. Configure internal network binding and `ALLOWED_NETWORKS` (Section 6).
5. Install TLS certificates in `./certs/` (Section 7).
6. Run deployment:
   ```bash
   ./deploy.sh
   ```
7. Create the initial SuperAdmin account (if `FIRST_SUPERADMIN_*` was not set in `.env`):
   ```bash
   docker compose exec backend python3 -m backend.app.cli bootstrap-admin
   ```

---

## 4. Environment Configuration

Generate strong, unique production secrets before running `./deploy.sh`:

- **`JWT_SECRET_KEY`** (minimum 32 characters):
  ```bash
  openssl rand -hex 32
  ```
- **`CREDENTIAL_ENCRYPTION_KEY`** (32-byte urlsafe base64 Fernet key):
  ```bash
  python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
  ```
  *(If Python `cryptography` is not installed on the host, generate via Docker: `docker run --rm python:3.13-slim python -c "import os,base64; print(base64.urlsafe_b64encode(os.urandom(32)).decode())"`)*
- **`MONGO_ROOT_PASSWORD`**:
  ```bash
  openssl rand -base64 24 | tr -dc 'A-Za-z0-9'
  ```

Update `.env` so `MONGODB_URL` matches `MONGO_ROOT_USER`, `MONGO_ROOT_PASSWORD`, and `DATABASE_NAME`:

```env
APP_ENV=production
ENV=production
ENABLE_API_DOCS=false
ALLOW_PUBLIC_REGISTRATION=false

MONGO_ROOT_USER=dbsentinel_admin
MONGO_ROOT_PASSWORD=<generated-mongo-password>
DATABASE_NAME=dbsentinel
MONGODB_URL=mongodb://dbsentinel_admin:<generated-mongo-password>@mongodb:27017/dbsentinel?authSource=admin

JWT_SECRET_KEY=<generated-jwt-secret>
CREDENTIAL_ENCRYPTION_KEY=<generated-fernet-key>
```

> **Important:** `CREDENTIAL_ENCRYPTION_KEY` encrypts all registered target database passwords and connection URIs stored in MongoDB. Back it up securely in your organization's password vault/KMS. Rotating or losing this key makes stored target credentials unreadable until re-entered.

---

## 5. Database Connection Configuration

DBSentinel monitors your organization's **existing** PostgreSQL, MySQL, MariaDB, MongoDB, and SQL Server instances over your internal network or VPN.

1. **Dedicated Read-Only Monitoring Accounts**:
   Create least-privilege read-only accounts on each target database instead of using `postgres`, `root`, or `sa`:
   - **PostgreSQL**:
     ```sql
     CREATE ROLE dbsentinel_ro WITH LOGIN PASSWORD '<strong-password>';
     GRANT pg_monitor TO dbsentinel_ro;
     GRANT pg_read_all_settings TO dbsentinel_ro;
     GRANT CONNECT ON DATABASE <target_db> TO dbsentinel_ro;
     GRANT USAGE ON SCHEMA public TO dbsentinel_ro;
     GRANT SELECT ON ALL TABLES IN SCHEMA public TO dbsentinel_ro;
     ```
   - **MySQL / MariaDB**:
     ```sql
     CREATE USER 'dbsentinel_ro'@'<dbsentinel-server-ip>' IDENTIFIED BY '<strong-password>' REQUIRE SSL;
     GRANT PROCESS, REPLICATION CLIENT ON *.* TO 'dbsentinel_ro'@'<dbsentinel-server-ip>';
     GRANT SELECT ON performance_schema.* TO 'dbsentinel_ro'@'<dbsentinel-server-ip>';
     GRANT SELECT ON <target_db>.* TO 'dbsentinel_ro'@'<dbsentinel-server-ip>';
     ```
   - **MongoDB**:
     Create a user with `clusterMonitor` and `read` (or `readAnyDatabase`) roles on the `admin` authentication database.
2. **TLS Verification for Target Databases**:
   DBSentinel enforces TLS certificate verification when TLS/SSL is enabled on a target database connection.
   If your target databases use certificates signed by your organization's internal CA, place the CA bundle at:
   ```text
   ./certs/ca/ca.crt
   ```
   `docker-compose.yml` mounts `./certs/ca` read-only at `/etc/dbsentinel/certs` and configures `DB_SSL_CA_FILE=/etc/dbsentinel/certs/ca.crt`.
3. **Target Network Reachability**:
   Ensure target databases' `pg_hba.conf` / MySQL user host grants / MongoDB `bindIp` / host firewalls allow connections from the DBSentinel server's internal IP.

---

## 6. Internal Network Setup

Never bind DBSentinel to unrestricted `0.0.0.0` without firewall enforcement, and never forward DBSentinel ports to the public internet.

### Scenario A: Localhost-Only Deployment (Single Server)

Use when administrators access DBSentinel exclusively on the host machine (or over an SSH local port forward `ssh -L 8443:127.0.0.1:8443 user@server`):

```env
DBSENTINEL_HOST=127.0.0.1
DBSENTINEL_PORT=8443
DBSENTINEL_HTTP_PORT=8080
ALLOWED_NETWORKS=127.0.0.1/32
FRONTEND_ORIGINS=https://127.0.0.1:8443
HTTPS_ENABLED=true
```

### Scenario B1: Organization LAN Deployment

Use when employees access DBSentinel directly over a segmented private LAN or VLAN:

1. Identify the server's private LAN interface IP (for example, `10.20.30.15` — replace with your actual interface IP).
2. Restrict `DBSENTINEL_HOST` to that specific private IP and set `ALLOWED_NETWORKS` to the authorized employee/admin CIDR ranges:
   ```env
   DBSENTINEL_HOST=10.20.30.15
   DBSENTINEL_PORT=8443
   DBSENTINEL_HTTP_PORT=8080
   ALLOWED_NETWORKS=127.0.0.1/32,10.20.0.0/16
   FRONTEND_ORIGINS=https://10.20.30.15:8443,https://dbsentinel.internal:8443
   HTTPS_ENABLED=true
   ```
3. If using an internal hostname (e.g., `dbsentinel.internal`), add an internal DNS A record or distribute it via internal DNS. Do not rely on public DNS.

### Scenario B2: VPN-Based Access (Recommended for Remote Admins / Multi-Site)

Use when employees connect over WireGuard, OpenVPN, or corporate IPSec VPN:

1. Bind `DBSENTINEL_HOST` to the server's VPN tunnel interface IP (for example, `10.88.0.1` on `wg0` or `tun0`) so DBSentinel is unreachable even from non-VPN LAN segments:
   ```env
   DBSENTINEL_HOST=10.88.0.1
   DBSENTINEL_PORT=8443
   DBSENTINEL_HTTP_PORT=8080
   ALLOWED_NETWORKS=127.0.0.1/32,10.88.0.0/24
   FRONTEND_ORIGINS=https://10.88.0.1:8443,https://dbsentinel.vpn.internal:8443
   HTTPS_ENABLED=true
   ```
2. Ensure the VPN daemon starts before Docker/DBSentinel binds to the VPN IP (or use systemd ordering), and restrict the VPN interface with host firewall rules (Section 8).

---

## 7. HTTPS Certificate Setup

Private keys must stay outside Git (`./certs/` is excluded in `.gitignore` and `.dockerignore`).

Required files in `./certs/`:
- `./certs/server.crt` — Server certificate (or fullchain PEM: server cert followed by intermediate CA).
- `./certs/server.key` — Unencrypted private key PEM (`chmod 600 certs/server.key`).
- `./certs/ca.crt` — Optional internal CA certificate.

### Option A: Organization / Internal CA-Issued Certificate (Recommended)

Generate a CSR containing Subject Alternative Names (SANs) for your internal IP and/or internal DNS name (never rely on CN alone), submit it to your organization's internal CA (Active Directory CS, HashiCorp Vault PKI, Step-CA, etc.), and install the signed certificate:

```bash
mkdir -p certs/ca
openssl req -new -newkey rsa:2048 -nodes \
  -keyout certs/server.key \
  -out certs/server.csr \
  -subj "/O=YourOrganization/CN=dbsentinel.internal" \
  -addext "subjectAltName=DNS:dbsentinel.internal,IP:10.20.30.15"
chmod 600 certs/server.key
```

Place the CA-signed certificate at `certs/server.crt` and the internal CA certificate at `certs/ca.crt` (and `certs/ca/ca.crt` if target databases also use the same internal CA).

### Option B: Internal Self-Signed Certificate (Controlled Private Network)

If your organization does not operate an internal PKI yet, generate a local SAN-enabled certificate and import `certs/server.crt` into authorized admin trust stores:

```bash
mkdir -p certs
openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout certs/server.key \
  -out certs/server.crt \
  -subj "/O=YourOrganization/CN=dbsentinel.internal" \
  -addext "subjectAltName=DNS:dbsentinel.internal,IP:127.0.0.1"
chmod 600 certs/server.key
```

*(Replace `IP:127.0.0.1` and `DNS:dbsentinel.internal` with your actual private LAN/VPN IP and internal hostname.)*

### Option C: HTTP-Only Mode (Isolated Dev / Testing Only)

For isolated offline testing where TLS certificates are not yet provisioned:

```env
HTTPS_ENABLED=false
DBSENTINEL_HOST=127.0.0.1
DBSENTINEL_PORT=8443
DBSENTINEL_HTTP_PORT=8080
FRONTEND_ORIGINS=http://127.0.0.1:8443
```

Never use `HTTPS_ENABLED=false` across untrusted or shared organization networks.

---

## 8. Firewall Configuration Examples

Always enforce network restrictions at the host firewall in addition to Nginx `ALLOWED_NETWORKS`.

### UFW (Ubuntu / Debian)

```bash
# Default deny incoming
sudo ufw default deny incoming
sudo ufw default allow outgoing

# Allow SSH only from admin subnet
sudo ufw allow from <ADMIN_SUBNET_CIDR> to any port 22 proto tcp

# Allow DBSentinel HTTPS port ONLY from authorized internal LAN/VPN subnet
sudo ufw allow from <AUTHORIZED_CIDR> to <DBSENTINEL_HOST> port 8443 proto tcp
sudo ufw allow from <AUTHORIZED_CIDR> to <DBSENTINEL_HOST> port 8080 proto tcp

# Explicitly do NOT open 8000 (backend) or 27017 (MongoDB)
sudo ufw enable
sudo ufw status verbose
```

### firewalld (RHEL / Rocky Linux)

```bash
sudo firewall-cmd --permanent --new-zone=dbsentinel-internal
sudo firewall-cmd --permanent --zone=dbsentinel-internal --add-source=<AUTHORIZED_CIDR>
sudo firewall-cmd --permanent --zone=dbsentinel-internal --add-port=8443/tcp
sudo firewall-cmd --permanent --zone=dbsentinel-internal --add-port=8080/tcp
sudo firewall-cmd --reload
sudo firewall-cmd --list-all --zone=dbsentinel-internal
```

### Docker + UFW Note

Docker manipulates `iptables` directly (`DOCKER-USER` chain) for published ports. Because `docker-compose.yml` binds `nginx` specifically to `${DBSENTINEL_HOST}`, binding to `127.0.0.1` or a VPN interface already prevents external exposure on other interfaces. For defense-in-depth on multi-homed hosts, also add `DOCKER-USER` rules:

```bash
# Example: drop traffic to published port 8443 unless from <AUTHORIZED_CIDR>
sudo iptables -I DOCKER-USER -p tcp --dport 8443 ! -s <AUTHORIZED_CIDR> -j DROP
```

---

## 9. Starting DBSentinel

```bash
./deploy.sh
```

`deploy.sh` checks Docker and Compose, validates `.env` and TLS certificates, builds production images, starts all containers, waits for health checks, and prints the internal access URL.

Create your first administrator account:

```bash
docker compose exec backend python3 -m backend.app.cli bootstrap-admin
```

---

## 10. Stopping DBSentinel

```bash
./stop.sh
```

This stops and removes containers while preserving all persistent Docker volumes (`dbsentinel_mongodb_data`, `dbsentinel_app_data`, `dbsentinel_backend_logs`, `dbsentinel_nginx_logs`).

To restart services safely:

```bash
./restart.sh
```

To inspect status and logs:

```bash
./status.sh
./logs.sh -f
./logs.sh -n 200 backend
```

---

## 11. Updating DBSentinel

1. Pull the latest verified release into the installation directory:
   ```bash
   git pull --ff-only
   ```
2. Review `.env.example` for any newly added environment variables and update `.env` if needed.
3. Back up MongoDB before upgrading (Section 12).
4. Rebuild and redeploy cleanly:
   ```bash
   ./deploy.sh
   ```

---

## 12. Backup and Recovery

### Backup MongoDB Application State

Run `mongodump` inside the isolated `mongodb` container (no public port required):

```bash
mkdir -p backups
chmod 700 backups
set -a && source .env && set +a
docker compose exec -T mongodb mongodump \
  --username "$MONGO_ROOT_USER" \
  --password "$MONGO_ROOT_PASSWORD" \
  --authenticationDatabase admin \
  --db "$DATABASE_NAME" \
  --archive --gzip > "backups/dbsentinel_$(date +%Y%m%d_%H%M%S).archive.gz"
chmod 600 backups/*.archive.gz
```

Also back up `.env` (specifically `CREDENTIAL_ENCRYPTION_KEY`) and `./certs/` in your encrypted offline/vault backup.

### Restore MongoDB Application State

```bash
set -a && source .env && set +a
docker compose exec -T mongodb mongorestore \
  --username "$MONGO_ROOT_USER" \
  --password "$MONGO_ROOT_PASSWORD" \
  --authenticationDatabase admin \
  --nsInclude="${DATABASE_NAME}.*" \
  --drop --archive --gzip < backups/<backup-file>.archive.gz
```

---

## 13. Troubleshooting

- **`./deploy.sh` fails on `JWT_SECRET_KEY` or `CREDENTIAL_ENCRYPTION_KEY`**:
  Ensure `.env` does not contain `CHANGE_ME` placeholders or development defaults. Generate fresh keys using the commands in Section 4.
- **403 Forbidden from Nginx**:
  The client IP is not included in `ALLOWED_NETWORKS`. Check the client's source IP (or VPN gateway IP) and add its CIDR to `ALLOWED_NETWORKS` in `.env`, then run `./restart.sh` (or `./deploy.sh` to re-render Nginx config — `./deploy.sh` or `docker compose up -d --force-recreate nginx` applies env changes).
- **Nginx fails to start with certificate error**:
  Verify `certs/server.crt` and `certs/server.key` exist, are valid PEM files, match each other, and `server.key` is not passphrase-protected.
- **Cannot connect to target internal database**:
  1. Verify the target database host is reachable from the `backend` container (`docker compose exec backend python3 -c "import socket; print(socket.gethostbyname('<db-host>'))"`).
  2. Verify target database firewall / `pg_hba.conf` allows the DBSentinel server's IP.
  3. If TLS is enabled on the target database with an internal CA, verify `./certs/ca/ca.crt` contains the full internal CA chain.
- **CORS error in browser**:
  Verify `FRONTEND_ORIGINS` in `.env` matches the exact `scheme://host:port` shown in the browser address bar.

---

## 14. Security Checklist

- [ ] `APP_ENV=production` and `ENV=production` in `.env`
- [ ] `ENABLE_API_DOCS=false` in `.env`
- [ ] `ALLOW_PUBLIC_REGISTRATION=false` in `.env`
- [ ] Unique `JWT_SECRET_KEY` (>= 32 chars) and `CREDENTIAL_ENCRYPTION_KEY` (Fernet) generated
- [ ] Strong unique `MONGO_ROOT_PASSWORD` set; `mongodb` has zero host ports
- [ ] `backend` and `frontend` have zero host ports
- [ ] `DBSENTINEL_HOST` bound to `127.0.0.1` or specific private LAN/VPN IP (not `0.0.0.0`)
- [ ] `ALLOWED_NETWORKS` restricted to exact authorized CIDRs (not `0.0.0.0/0`)
- [ ] Host firewall (`ufw`/`firewalld`/`iptables`) restricts access to `${DBSENTINEL_PORT}`
- [ ] `HTTPS_ENABLED=true` with valid organization/internal-CA TLS certificate and `chmod 600 certs/server.key`
- [ ] Target databases use dedicated read-only monitoring roles with TLS verification enabled
- [ ] `.env`, `./certs/`, and `./backups/` have `600`/`700` permissions and are excluded from Git
