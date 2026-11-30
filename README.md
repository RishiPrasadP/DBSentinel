# DBSentinel – Database Monitoring, Security & Administration Platform

> Enterprise-grade database observability, security posture governance, and real-time telemetry streaming for PostgreSQL, MySQL, MongoDB, and Microsoft SQL Server.

Built following the **Google Stitch** "Obsidian Sentinel" enterprise design system specifications.

---

## Architecture Overview

- **Core Framework**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS configured with exact Obsidian Sentinel color tokens (`#001637` Deep Navy, `#0051D5` / `#2563EB` Electric Blue, `#F8F9FF` Low-Glare Surface Canvas, `#FFFFFF` Container Surface, etc.)
- **Charting**: Recharts (Dynamic multi-line trends, connection pool areas, engine donuts, dual-axis QPS/latency, and circular radial gauge meters)
- **Streaming Telemetry**: High-frequency 1s/5s/30s pulse generator with jitter-free tabular numbers (`tabular-nums`), pause/resume, and snapshot capture
- **Backend Readiness**: Integrated REST API client prepared for Python FastAPI (`http://127.0.0.1:8000/api/v1`) with fallback to realistic mock data

---

## Application Navigation & Page Inventory

### OVERVIEW
1. **Fleet Dashboard** (`/dashboard`): Global infrastructure health, 48 servers, 184 databases, engine distribution donut, fleet latency percentiles, and live node status.
2. **Live Monitoring** (`/live-monitoring`): 1-second telemetry stream, 5 vital cards (Connections, P95/P99 latency, Buffer cache hit, Disk IOPS, Network throughput), 4 real-time charts, circular gauges (`/data`, `/wal`, `/backups`), and the **Live Slow Query Inspector** with execution plan trees (`EXPLAIN ANALYZE`).
3. **Alerts Center** (`/alerts-center`): Incident triage center with P1–P4 severity cards, active incident feeds, investigative forensics drawer, and alert rule threshold configuration.

### INFRASTRUCTURE
4. **Servers** (`/servers`): Server fleet inventory, cloud region filters, node hardware telemetry (CPU, RAM, Storage, Network sparklines), associated databases table, and new server registration modal.
5. **Databases** (`/databases`): Multi-engine catalog with 7 deep-dive tabs (**Overview**, **Performance & Latency**, **Schema & Tables**, **Users & Grants**, **Slow Queries & Activity**, **Security & Posture**, **Settings & Backups**).
6. **Monitoring Agents** (`/monitoring-agents`): Zero-overhead eBPF agent daemons, node heartbeats, and secure installation token instructions.

### DATABASE MANAGEMENT
7. **Database Users** (`/database-users`): Internal database engine user accounts (PostgreSQL, MySQL, MongoDB, SQL Server), SCRAM-SHA-256 validation, account lock/unlock, and credential rotation.
8. **Roles & Permissions** (`/roles-permissions`): Clear segregation between Platform Console RBAC roles and internal Database Engine roles with an interactive permission matrix.
9. **Schema Changes** (`/schema-changes`): DDL alteration auditing, table partitions, index additions, and before-and-after SQL diff comparisons.

### SECURITY & AUDIT
10. **Security Center** (`/security-center`): Threat detection, exposure assessment (zero public endpoints), failed login baselines, superuser grant auditing, and one-click remediation.
11. **Activity Logs** (`/activity-logs`): Immutable transaction audit trail, actor client IPs, category filters, and CSV export.
12. **Reports** (`/reports`): SLA uptime verification (99.98%), SOC2 compliance audit, query profiling analysis, and on-demand PDF / CSV downloads.

### SYSTEM
13. **Platform Users** (`/platform-users`): Human console administrators, invitation workflow with encrypted one-time links, and hardware FIDO2 MFA tracking.
14. **Notifications** (`/notifications`): Event feed, unread markers, and granular delivery routing (push, sound, email, P1 broadcasts).
15. **Settings** (`/settings`): Appearance (Light/Dark/System), FastAPI backend connection, telemetry retention (30d, 90d, 1y).
16. **My Profile** (`/my-profile`): Dr. Sarah Jenkins profile, hardware MFA YubiKey configuration, in-place password rotation, and active session revocation.

---

## Running the Application Locally

```bash
# 1. Start the Vite local development server
npm run dev

# 2. Build for production with TypeScript compilation and code-splitting
npm run build

# 3. Preview production build locally
npm run preview
```

The application runs on `http://localhost:3000`.
To sign in, visit `/login` and submit the credentials to access the console.
