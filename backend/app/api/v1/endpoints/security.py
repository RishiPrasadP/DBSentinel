"""
Database Security & Posture Endpoints for DBSentinel API v1.
Security posture score (0-100), vulnerability findings, and detected security audit events.
"""
from typing import List, Dict, Any
from fastapi import APIRouter, Depends

from backend.app.schemas.security import (
    SecurityPostureResponse,
    SecurityEventResponse,
)
from backend.app.services.security_service import security_service
from backend.app.core.dependencies import get_current_user

router = APIRouter()


@router.get("/posture", response_model=SecurityPostureResponse)
async def get_posture(current_user: Dict[str, Any] = Depends(get_current_user)):
    return await security_service.get_security_posture()


@router.get("/events", response_model=List[SecurityEventResponse])
async def list_security_events(current_user: Dict[str, Any] = Depends(get_current_user)):
    return await security_service.list_security_events()
