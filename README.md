# DBSentinel – Database Monitoring, Administration & Security Platform

> Centralized database observability, administration, security posture governance, and real-time telemetry streaming for **PostgreSQL**, **MySQL**, **MariaDB**, **MongoDB**, and **Microsoft SQL Server**.

---

## Key Capabilities

- **Multi-Engine Database Monitoring**: Real-time and historical telemetry across PostgreSQL, MySQL, MariaDB, MongoDB, and SQL Server through engine-specific adapters.
- **6-Step Onboarding Wizards**:
  - **Add Monitored Database** (`Identity → Connection → Metrics → Privileges → Diagnostics → Activation`) with live connection testing, SSL/TLS options, least-privilege grant scripts, and server dependency indicators.
  - **Add Monitored Server Host** (`Identity → OS Platform → Collector → Metrics → Diagnostics → Activation`) supporting both eBPF daemon agents and agentless SSH bastion collection without exposing secrets or marking pending hosts as monitored before collector verification.
- **Database & Platform Security**: Argon2id password hashing, HS256 JWT access/refresh authentication, AES/Fernet encrypted target database credentials, TLS certificate verification, security posture scoring (0–100), privilege auditing, and immutable audit logs.
- **Private Organization Deployment (Mode 2)**: Self-hosted Docker Compose deployment behind an internal Nginx HTTPS reverse proxy with CIDR network allowlisting (`ALLOWED_NETWORKS`), isolated MongoDB storage (`internal: true`), non-root containers, and administrator lifecycle scripts (`deploy.sh`, `stop.sh`, `restart.sh`, `status.sh`, `logs.sh`).
- **Real-Time Observability & Alerting**: Authenticated WebSocket live telemetry streaming (`/ws` & `/api/v1/ws`), threshold alert rules, incident triage workflows, slow query `EXPLAIN ANALYZE` tree inspection, and executive/compliance reports.
- **Modern Theme System**: Persisted **Dark**, **Light**, and **System** modes with RGB alpha-channel CSS tokens, Portal-mounted accessible modals and dropdowns, and responsive desktop/tablet/mobile layouts.

---

## Technology Stack

### Frontend (`frontend/`)
- **Framework**: React 18 + TypeScript + Vite (`vite.config.ts` on `127.0.0.1:3000` with `/api/v1` and `/ws` dev proxy)
- **Production Serving**: Unprivileged Nginx (`nginxinc/nginx-unprivileged:1.27-alpine`) serving the static production build behind the internal reverse proxy
- **Styling & Design System**: Tailwind CSS with centralized CSS variables (`--bg-base`, `--bg-card`, `--border-color`, RGB channel tokens), subtle glassmorphism, and dark/light theme support
- **Charts & Visualization**: Recharts (multi-series area/line charts, stacked connection charts, heatmaps, engine distribution donuts, sparklines, and event timelines)
- **Routing & UI Primitives**: React Router v6, reusable Portal modal/wizard/form components (`frontend/src/components/ui/`), and Lucide / Material Symbols icons

### Backend (`backend/`)
- **API Framework**: Python + FastAPI (`backend/app/main.py`) with OpenAPI docs at `/docs` and `/redoc` (disabled in production unless `ENABLE_API_DOCS=true`)
- **Central Application Database**: MongoDB using **PyMongo Async (`AsyncMongoClient`)** (with in-memory async fallback for non-production offline testing)
- **Validation & Settings**: Pydantic v2 & `pydantic-settings` (`BaseSettings`) with strict production secret and CIDR validation
- **Security**: Argon2 (`argon2-cffi`) password hashing, HS256 JWT access/refresh tokens, AES/Fernet target credential encryption, TLS verification enforcement, and gated public registration (`ALLOW_PUBLIC_REGISTRATION=false` by default)
- **Real-Time & Scheduling**: Authenticated FastAPI WebSockets (`backend/app/realtime/websocket.py`) and async background telemetry scheduler (`backend/app/monitoring/scheduler.py`)
- **Testing**: `pytest` + `pytest-asyncio` + `httpx` (`ASGITransport`)

### Reverse Proxy & Infrastructure
- **Nginx Reverse Proxy (`nginx/`)**: Terminates TLS 1.2/1.3, enforces `ALLOWED_NETWORKS` CIDR allowlists, redirects HTTP to HTTPS, applies security headers, and routes `/`, `/api/`, and `/ws` internally without exposing backend or MongoDB ports.

---

## Project Structure

```text
DBSentinel/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI app, lifespan, CORS, WebSockets, exception handlers
│   │   ├── cli.py                       # Admin CLI (bootstrap-admin, cleanup-demo-data)
│   │   ├── api/v1/
│   │   │   ├── router.py                # API v1 router mounted at /api/v1
│   │   │   └── endpoints/               # auth, users, servers, databases, monitoring, alerts, security, administration, reports, explorer
│   │   ├── adapters/                    # BaseDatabaseAdapter, PostgreSQL, MySQL/MariaDB, MongoDB, SQL Server
│   │   ├── core/                        # config.py, security.py, dependencies.py, exceptions.py
│   │   ├── db/                          # mongo.py (AsyncMongoClient), mock_mongo.py, indexes.py
│   │   ├── monitoring/                  # agent.py, scheduler.py
│   │   ├── realtime/                    # websocket.py
│   │   ├── schemas/                     # Pydantic v2 request/response schemas
│   │   └── services/                    # auth, server, database, explorer, discovery, metrics, alert, security services
│   ├── tests/                           # pytest async API, isolation, explorer, and deployment security test suite
│   ├── Dockerfile                       # Multi-stage non-root production container build
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/                      # ModalLayout, ModalBackdrop, ModalHeader, ModalFooter, FormSelect, FormField, PasswordField, WizardProgress, etc.
│   │   │   ├── wizards/                 # AddDatabaseWizard.tsx, AddServerWizard.tsx
│   │   │   ├── layout/                  # MainLayout.tsx, AppHeader.tsx, AppSidebar.tsx
│   │   │   ├── charts/                  # ConnectionStackedChart, QueryHeatmap, DatabaseTimeline, Sparkline
│   │   │   └── common/                  # StatusBadge, MetricCard, PageHeader, DataTable
│   │   ├── context/                     # AuthContext, ThemeContext, ToastContext
│   │   ├── pages/                       # auth, dashboard, infrastructure, monitoring, alerts, database-management, security, reports, system
│   │   └── services/api/                # apiClient.ts, explorerApi.ts
│   ├── Dockerfile                       # Multi-stage static production build + unprivileged Nginx
│   ├── nginx-static.conf                # Internal SPA server configuration
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.ts
├── nginx/
│   ├── nginx.conf                       # Main reverse proxy configuration
│   └── entrypoint.sh                    # Generates CIDR allowlist & HTTP/HTTPS server blocks
├── certs/                               # Runtime TLS certificates & internal CA bundles (gitignored)
├── docker-compose.yml                   # Isolated MongoDB + Backend + Frontend + Nginx stack
├── .env.example                         # Production deployment environment template
├── .dockerignore
├── deploy.sh                            # Pre-flight validation, image build, startup, and health checks
├── stop.sh                              # Safe shutdown (preserves persistent volumes)
├── restart.sh                           # Safe service restart & status check
├── status.sh                            # Container status, health, and endpoint summary
├── logs.sh                              # Log viewer with service filter and -f/--follow
├── DEPLOYMENT.md                        # Full organization deployment, TLS, firewall & backup guide
└── README.md
```

---

## Application Routes

### Authentication
- `/login` – Operator sign-in
- `/signup` – Account registration (disabled by default when `ALLOW_PUBLIC_REGISTRATION=false`)
- `/forgot-password` & `/reset-password` – Password recovery workflow
- `/verify-email` – Email verification status

### Console Sections
- **Overview**: `/dashboard`, `/live-monitoring`, `/alerts-center`
- **Infrastructure**: `/servers`, `/databases`, `/databases/:id`, `/monitoring-agents`, `/database-explorer`
- **Database Management**: `/database-users`, `/roles-permissions`, `/schema-changes`
- **Security & Audit**: `/security-center`, `/activity-logs`, `/reports`
- **System**: `/platform-users`, `/notifications`, `/settings`, `/my-profile`

---

## Organization Deployment (Docker Compose)

For full localhost, private LAN, and VPN deployment instructions (including TLS certificate setup, firewall rules, and MongoDB backup/restore), see **[DEPLOYMENT.md](DEPLOYMENT.md)**.

### Quick Start

```bash
# 1. Configure environment & secrets
cp .env.example .env
chmod 600 .env
# Edit .env and set strong JWT_SECRET_KEY, CREDENTIAL_ENCRYPTION_KEY,
# MONGO_ROOT_PASSWORD, MONGODB_URL, DBSENTINEL_HOST, and ALLOWED_NETWORKS

# 2. Place TLS certificates in ./certs/ (server.crt, server.key with chmod 600)
#    and optional internal DB CA bundle at ./certs/ca/ca.crt

# 3. Validate, build, start, and verify health
./deploy.sh

# 4. Create the initial SuperAdmin account
docker compose exec backend python3 -m backend.app.cli bootstrap-admin
```

Management scripts:
- `./status.sh` – View container health and configured internal endpoint
- `./logs.sh -f` – Follow container logs (or `./logs.sh -n 200 backend`)
- `./restart.sh` – Restart containers safely
- `./stop.sh` – Stop containers while preserving persistent volumes

---

## Running Locally (Development)

### 1. Backend Setup (FastAPI + MongoDB)

Ensure MongoDB is running (or configure `MONGODB_URL` in `backend/.env` based on `backend/.env.example`):

```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
cd ..

# Generate local JWT_SECRET_KEY / CREDENTIAL_ENCRYPTION_KEY in backend/.env,
# and set ALLOW_PUBLIC_REGISTRATION=true if testing self-registration locally.

# Start FastAPI server (http://127.0.0.1:8000)
PYTHONPATH=. uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

- Health check: `GET http://127.0.0.1:8000/api/v1/health`
- Interactive OpenAPI docs (non-production): `http://127.0.0.1:8000/docs`
- Bootstrap local SuperAdmin: `PYTHONPATH=. python3 -m backend.app.cli bootstrap-admin`

### 2. Frontend Setup (React + Vite)

```bash
cd frontend
npm install

# Start Vite dev server (http://127.0.0.1:3000, proxies /api/v1 and /ws to 127.0.0.1:8000)
npm run dev

# Production TypeScript check & Vite build
npm run build
```

---

## Running Tests

### Backend Test Suite

```bash
# Deployment & security controls suite
PYTHONPATH=. pytest backend/tests/test_deployment_security.py -v

# Full backend test suite
PYTHONPATH=. pytest backend/tests -v
```

### Frontend Build Verification

```bash
cd frontend && npm run build
```
