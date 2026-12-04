"""
Host Server Management Endpoints for DBSentinel API v1.
Multi-user isolated inventory, resource telemetry heartbeats, disconnect state, and server deletion.
"""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, status

from backend.app.schemas.servers import (
    ServerCreateRequest,
    ServerUpdateRequest,
    ServerHeartbeatRequest,
    ServerResponse,
    ServerDetailResponse,
)
from backend.app.services.server_service import server_service
from backend.app.core.dependencies import get_current_user, require_role

router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("", response_model=List[ServerResponse])
async def list_servers(
    environment: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await server_service.list_servers(owner_id=_owner(current_user), environment=environment)


@router.get("/{server_id}", response_model=ServerDetailResponse)
async def get_server(
    server_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await server_service.get_server(server_id, owner_id=_owner(current_user))


@router.post("", response_model=ServerResponse, status_code=status.HTTP_201_CREATED)
async def create_server(
    payload: ServerCreateRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await server_service.create_server(payload, owner_id=_owner(current_user))


@router.put("/{server_id}", response_model=ServerResponse)
async def update_server(
    server_id: str,
    payload: ServerUpdateRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await server_service.update_server(server_id, payload, owner_id=_owner(current_user))


@router.post("/{server_id}/heartbeat", response_model=ServerResponse)
async def server_heartbeat(
    server_id: str,
    payload: ServerHeartbeatRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await server_service.record_heartbeat(server_id, payload, owner_id=_owner(current_user))


@router.post("/{server_id}/disconnect", response_model=ServerResponse)
async def disconnect_server(
    server_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await server_service.disconnect_collector(server_id, owner_id=_owner(current_user))


@router.delete("/{server_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_server(
    server_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin"])),
):
    await server_service.delete_server(server_id, owner_id=_owner(current_user))
    return None
