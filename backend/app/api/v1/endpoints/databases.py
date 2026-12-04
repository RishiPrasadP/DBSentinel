"""
Database Management Endpoints for DBSentinel API v1.
Multi-user isolated inventory, registration, connection testing, metrics push, and cleanup.
"""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, status

from backend.app.schemas.databases import (
    DatabaseCreateRequest,
    DatabaseUpdateRequest,
    DatabaseMetricsPushRequest,
    DatabaseResponse,
    EngineDetectRequest,
    EngineDetectResponse,
    TestConnectionRequest,
)
from backend.app.adapters.base import TestConnectionResponse
from backend.app.services.database_service import database_service
from backend.app.core.dependencies import get_current_user, require_role

router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("", response_model=List[DatabaseResponse])
async def list_databases(
    engine: Optional[str] = None,
    status: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await database_service.list_databases(
        owner_id=_owner(current_user), engine=engine, status=status
    )


@router.get("/{database_id}", response_model=DatabaseResponse)
async def get_database(
    database_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await database_service.get_database_by_id(database_id, owner_id=_owner(current_user))


@router.post("", response_model=DatabaseResponse, status_code=status.HTTP_201_CREATED)
async def create_database(
    payload: DatabaseCreateRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await database_service.create_database(payload, owner_id=_owner(current_user))


@router.put("/{database_id}", response_model=DatabaseResponse)
async def update_database(
    database_id: str,
    payload: DatabaseUpdateRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await database_service.update_database(
        database_id, payload, owner_id=_owner(current_user)
    )


@router.post("/{database_id}/metrics", response_model=DatabaseResponse)
async def push_database_metrics(
    database_id: str,
    payload: DatabaseMetricsPushRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await database_service.push_metrics(database_id, payload, owner_id=_owner(current_user))


@router.post("/{database_id}/disconnect", response_model=DatabaseResponse)
async def disconnect_database(
    database_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await database_service.disconnect_database(database_id, owner_id=_owner(current_user))


@router.delete("/{database_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_database(
    database_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin"])),
):
    await database_service.delete_database(database_id, owner_id=_owner(current_user))
    return None


@router.post("/test-connection", response_model=TestConnectionResponse)
async def test_connection(
    payload: TestConnectionRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await database_service.test_database_connection(payload)


@router.post("/detect-engine", response_model=EngineDetectResponse)
async def detect_engine(
    payload: EngineDetectRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    """Detect database engine from connection URI, wire protocol probe, or port heuristics."""
    return await database_service.detect_engine(payload)
