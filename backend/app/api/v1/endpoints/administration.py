"""
Database Administration Endpoints for DBSentinel API v1.
Controlled operations: session monitoring/kill, user privilege audits, and backup records.
"""
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, status

from backend.app.schemas.administration import (
    DatabaseUserAuditItem,
    ActiveSessionItem,
    BackupRecordResponse,
)
from backend.app.services.database_service import database_service
from backend.app.core.dependencies import get_current_user, require_role

router = APIRouter()


@router.get("/users/{database_id}", response_model=List[DatabaseUserAuditItem])
async def inspect_database_users(
    database_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    target = await database_service.get_database_by_id(database_id)
    adapter = database_service.get_adapter(target.engine)
    users = await adapter.inspect_users(
        host=target.host,
        port=target.port,
        database=target.database_name,
        username=target.username,
    )
    return [
        DatabaseUserAuditItem(
            username=u.get("username", "unknown"),
            is_superuser=u.get("is_superuser", False),
            account_locked=u.get("account_locked", False),
            granted_roles=u.get("granted_roles", []),
            auth_method=u.get("auth_plugin", "scram-sha-256"),
        )
        for u in users
    ]


@router.get("/sessions/{database_id}", response_model=List[ActiveSessionItem])
async def inspect_sessions(
    database_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    target = await database_service.get_database_by_id(database_id)
    adapter = database_service.get_adapter(target.engine)
    sessions = await adapter.inspect_sessions(
        host=target.host,
        port=target.port,
        database=target.database_name,
        username=target.username,
    )
    return [
        ActiveSessionItem(
            session_id=str(s.get("session_id")),
            username=s.get("username", "app"),
            client_address=s.get("client_address", "127.0.0.1"),
            database=s.get("database", target.database_name),
            state=s.get("state", "active"),
            current_query=s.get("query"),
            duration_seconds=s.get("time_seconds", 0.0),
        )
        for s in sessions
    ]
