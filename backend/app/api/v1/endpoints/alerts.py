"""
Alerts & Notification Endpoints for DBSentinel API v1.
Multi-user isolated alert rules and incident triage lifecycle.
"""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, status

from backend.app.schemas.alerts import (
    AlertRuleCreateRequest,
    AlertRuleResponse,
    AlertResponse,
    AlertStatusUpdateRequest,
)
from backend.app.services.alert_service import alert_service
from backend.app.core.dependencies import get_current_user, require_role

router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("/rules", response_model=List[AlertRuleResponse])
async def list_rules(current_user: Dict[str, Any] = Depends(get_current_user)):
    return await alert_service.list_rules(owner_id=_owner(current_user))


@router.post("/rules", response_model=AlertRuleResponse, status_code=status.HTTP_201_CREATED)
async def create_rule(
    payload: AlertRuleCreateRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await alert_service.create_rule(payload, owner_id=_owner(current_user))


@router.get("", response_model=List[AlertResponse])
async def list_alerts(
    status: Optional[str] = None,
    severity: Optional[str] = None,
    target_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await alert_service.list_alerts(
        owner_id=_owner(current_user),
        status=status,
        severity=severity,
        target_id=target_id,
    )


@router.patch("/{alert_id}/status", response_model=AlertResponse)
async def update_alert_status(
    alert_id: str,
    payload: AlertStatusUpdateRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    return await alert_service.update_alert_status(
        alert_id, payload, owner_id=_owner(current_user)
    )
