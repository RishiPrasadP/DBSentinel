"""
Database Administration Endpoints for DBSentinel API v1.
Multi-user isolated session monitoring, user privilege audits, and backup records.
"""
from typing import List, Dict, Any
from fastapi import APIRouter, Depends

from backend.app.schemas.administration import (
    DatabaseUserAuditItem,
    ActiveSessionItem,
    BackupRecordResponse,
)
from backend.app.services.database_service import database_service
from backend.app.core.dependencies import get_current_user, require_role
from backend.app.db.mongo import get_database

router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("/users/{database_id}", response_model=List[DatabaseUserAuditItem])
async def inspect_database_users(
    database_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    target = await database_service.get_database_by_id(database_id, owner_id=_owner(current_user))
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
    target = await database_service.get_database_by_id(database_id, owner_id=_owner(current_user))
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


@router.get("/backups", response_model=List[BackupRecordResponse])
async def list_backups(current_user: Dict[str, Any] = Depends(get_current_user)):
    db = get_database()
    backups_col = db.get_collection("backups")
    cursor = backups_col.find({"owner_id": _owner(current_user)})
    docs = await cursor.to_list(length=200) if hasattr(cursor, "to_list") else await cursor
    return [
        BackupRecordResponse(
            id=str(d.get("id") or d.get("_id")),
            database_id=d.get("database_id", ""),
            database_name=d.get("database_name", ""),
            backup_type=d.get("backup_type", "full"),
            size_mb=d.get("size_mb", 0.0),
            status=d.get("status", "completed"),
            storage_location=d.get("storage_location", ""),
            checksum_sha256=d.get("checksum_sha256", ""),
            created_at=d.get("created_at"),
            completed_at=d.get("completed_at"),
        )
        for d in docs
    ]
