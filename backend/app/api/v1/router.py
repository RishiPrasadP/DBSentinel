"""
Central API v1 Router for DBSentinel.
Mounts modular endpoint routers for auth, users, servers, databases, monitoring, alerts, security, administration, and reports.
"""
from fastapi import APIRouter

from backend.app.api.v1.endpoints import (
    auth,
    users,
    servers,
    databases,
    monitoring,
    alerts,
    security,
    administration,
    reports,
    explorer,
)

api_v1_router = APIRouter()

api_v1_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_v1_router.include_router(users.router, prefix="/users", tags=["Users & RBAC"])
api_v1_router.include_router(servers.router, prefix="/servers", tags=["Host Servers"])
api_v1_router.include_router(databases.router, prefix="/databases", tags=["Databases"])
api_v1_router.include_router(monitoring.router, prefix="", tags=["Monitoring & Metrics"])
api_v1_router.include_router(alerts.router, prefix="/alerts", tags=["Alerts & Incidents"])
api_v1_router.include_router(security.router, prefix="/security", tags=["Database Security & Posture"])
api_v1_router.include_router(administration.router, prefix="/admin", tags=["Database Administration"])
api_v1_router.include_router(reports.router, prefix="/reports", tags=["Reports & Compliance"])
api_v1_router.include_router(explorer.router, prefix="/explorer", tags=["Database Discovery & Explorer"])
