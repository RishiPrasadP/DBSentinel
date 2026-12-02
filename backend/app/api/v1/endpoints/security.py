"""
Database Security & Posture Endpoints for DBSentinel API v1.
Multi-user isolated posture score, vulnerability findings, security events, and audit logs.
"""
from typing import List, Dict, Any
from fastapi import APIRouter, Depends

from backend.app.schemas.security import (
    SecurityPostureResponse,
    SecurityEventResponse,
    AuditLogEntry,
)
from backend.app.services.security_service import security_service
from backend.app.core.dependencies import get_current_user

router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("/posture", response_model=SecurityPostureResponse)
async def get_posture(current_user: Dict[str, Any] = Depends(get_current_user)):
    return await security_service.get_security_posture(owner_id=_owner(current_user))


@router.get("/events", response_model=List[SecurityEventResponse])
async def list_security_events(current_user: Dict[str, Any] = Depends(get_current_user)):
    return await security_service.list_security_events(owner_id=_owner(current_user))


@router.get("/audit-logs", response_model=List[AuditLogEntry])
async def list_audit_logs(current_user: Dict[str, Any] = Depends(get_current_user)):
    return await security_service.list_audit_logs(owner_id=_owner(current_user))
