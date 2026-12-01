# DBSentinel – Database Monitoring, Administration & Security Platform

> Centralized database observability, administration, security posture governance, and real-time telemetry streaming for **PostgreSQL**, **MySQL**, **MariaDB**, **MongoDB**, and **Microsoft SQL Server**.

---

## Key Capabilities

- **Multi-Engine Database Monitoring**: Real-time and historical telemetry across PostgreSQL, MySQL, MariaDB, MongoDB, and SQL Server through engine-specific adapters.
- **6-Step Onboarding Wizards**:
  - **Add Monitored Database** (`Identity → Connection → Metrics → Privileges → Diagnostics → Activation`) with live connection testing, SSL/TLS options, least-privilege grant scripts, and server dependency indicators.
  - **Add Monitored Server Host** (`Identity → OS Platform → Collector → Metrics → Diagnostics → Activation`) supporting both eBPF daemon agents and agentless SSH bastion collection without exposing secrets or marking pending hosts as monitored before collector verification.
- **Database & Platform Security**: Argon2id password hashing, JWT access/refresh authentication, AES/Fernet encrypted target database credentials, security posture scoring (0–100), privilege auditing, and immutable audit logs.
- **Real-Time Observability & Alerting**: WebSocket live telemetry streaming (`/ws` & `/api/v1/ws`), threshold alert rules, incident triage workflows, slow query `EXPLAIN ANALYZE` tree inspection, and executive/compliance reports.
- **Modern Theme System**: Persisted **Dark**, **Light**, and **System** modes with RGB alpha-channel CSS tokens, Portal-mounted accessible modals and dropdowns, and responsive desktop/tablet/mobile layouts.

---

## Technology Stack

### Frontend (`frontend/`)
- **Framework**: React 18 + TypeScript + Vite (`vite.config.ts` on port `3000`)
- **Styling & Design System**: Tailwind CSS with centralized CSS variables (`--bg-base`, `--bg-card`, `--border-color`, RGB channel tokens), subtle glassmorphism, and dark/light theme support
- **Charts & Visualization**: Recharts (multi-series area/line charts, stacked connection charts, heatmaps, engine distribution donuts, sparklines, and event timelines)
- **Routing & UI Primitives**: React Router v6, reusable Portal modal/wizard/form components (`frontend/src/components/ui/`), and Lucide / Material Symbols icons

### Backend (`backend/`)
- **API Framework**: Python + FastAPI (`backend/app/main.py`) with OpenAPI docs at `/docs` and `/redoc`
- **Central Application Database**: MongoDB using **PyMongo Async (`AsyncMongoClient`)** (with in-memory async fallback for offline testing)
- **Validation & Settings**: Pydantic v2 & `pydantic-settings` (`BaseSettings`)
- **Security**: Argon2 (`argon2-cffi`) password hashing, HS256 JWT access/refresh tokens, and AES/Fernet target credential encryption
- **Real-Time & Scheduling**: FastAPI WebSockets (`backend/app/realtime/websocket.py`) and async background telemetry scheduler (`backend/app/monitoring/scheduler.py`)
- **Testing**: `pytest` + `pytest-asyncio` + `httpx` (`ASGITransport`)

---

## Project Structure

```text
DB/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI app, lifespan, CORS, WebSockets, exception handlers
│   │   ├── api/v1/
│   │   │   ├── router.py                # API v1 router mounted at /api/v1
│   │   │   └── endpoints/               # auth, users, servers, databases, monitoring, alerts, security, administration, reports
│   │   ├── adapters/                    # BaseDatabaseAdapter, PostgreSQL, MySQL/MariaDB, MongoDB, SQL Server
│   │   ├── core/                        # config.py, security.py, dependencies.py, exceptions.py
│   │   ├── db/                          # mongo.py (AsyncMongoClient), mock_mongo.py, indexes.py
│   │   ├── monitoring/                  # agent.py, scheduler.py
│   │   ├── realtime/                    # websocket.py
│   │   ├── schemas/                     # Pydantic v2 request/response schemas
│   │   └── services/                    # auth, server, database, metrics, alert, security services
│   ├── tests/                           # pytest async API test suite
│   ├── Dockerfile                       # Multi-stage production container build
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
│   │   └── services/                    # apiClient.ts & mockData.ts
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.ts
└── README.md
```

---

## Application Routes

### Authentication
- `/login` – Operator sign-in
- `/signup` – Account registration with password strength validation
- `/forgot-password` & `/reset-password` – Password recovery workflow
- `/verify-email` – Email verification status

### Console Sections
- **Overview**: `/dashboard`, `/live-monitoring`, `/alerts-center`
- **Infrastructure**: `/servers`, `/databases`, `/databases/:id`, `/monitoring-agents`
- **Database Management**: `/database-users`, `/roles-permissions`, `/schema-changes`
- **Security & Audit**: `/security-center`, `/activity-logs`, `/reports`
- **System**: `/platform-users`, `/notifications`, `/settings`, `/my-profile`

---

## Running Locally

### 1. Backend Setup (FastAPI + MongoDB)

Ensure MongoDB is running (or configure `MONGODB_URL` in `backend/.env` based on `backend/.env.example`):

```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
cd ..

# Start FastAPI server (http://127.0.0.1:8000)
PYTHONPATH=. uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

- Health check: `GET http://127.0.0.1:8000/api/v1/health`
- Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup (React + Vite)

```bash
cd frontend
npm install

# Start Vite dev server (http://localhost:3000)
npm run dev

# Production TypeScript check & Vite build
npm run build
```

### 3. Docker (Backend)

```bash
cd backend
docker build -t dbsentinel-backend .
docker run -p 8000:8000 --env-file .env dbsentinel-backend
```

---

## Running Tests

### Backend Test Suite

```bash
PYTHONPATH=. pytest backend/tests -v
```

### Frontend Build Verification

```bash
cd frontend && npm run build
```
