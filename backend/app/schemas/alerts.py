"""
Alerts & Incident Notification Pydantic Schemas for DBSentinel.
Matches both React frontend contract and modular alert service models.
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Any
from datetime import datetime


class AlertRuleCreateRequest(BaseModel):
    name: str = Field(..., min_length=2)
    metric_name: str = "cpu_percent"
    comparison_operator: str = ">"
    threshold_value: float = 85.0
    duration_seconds: int = 60
    severity: str = "WARNING"
    engine: Optional[str] = None
    target_id: Optional[str] = None
    notification_channels: List[str] = ["in-app", "email"]
    is_enabled: bool = True


AlertRuleCreate = AlertRuleCreateRequest


class AlertRuleResponse(BaseModel):
    id: str
    owner_id: Optional[str] = None
    name: str
    metric_name: str
    comparison_operator: str = ">"
    threshold_value: float = 85.0
    duration_seconds: int = 60
    severity: str = "WARNING"
    engine: Optional[str] = None
    target_id: Optional[str] = None
    notification_channels: List[str] = []
    is_enabled: bool = True
    created_at: Optional[Any] = None
    updated_at: Optional[Any] = None


class AlertResponse(BaseModel):
    id: str
    owner_id: Optional[str] = None
    rule_id: Optional[str] = None
    rule_name: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    message: Optional[str] = None
    severity: str = "WARNING"
    status: str = "ACTIVE"
    target_id: Optional[str] = None
    target_name: Optional[str] = None
    target_type: Optional[str] = "database"
    server_id: Optional[str] = None
    server: Optional[str] = None
    database_id: Optional[str] = None
    database: Optional[str] = None
    engine: Optional[str] = None
    metric_name: Optional[str] = None
    current_value: Optional[float] = None
    threshold_value: Optional[float] = None
    value: Optional[float] = None
    threshold: Optional[float] = None
    timestamp: Optional[str] = None
    triggered_at: Optional[Any] = None
    created_at: Optional[Any] = None
    acknowledged_at: Optional[Any] = None
    acknowledged_by: Optional[str] = None
    resolved_at: Optional[Any] = None
    recommended_action: Optional[str] = None


class AlertStatusUpdateRequest(BaseModel):
    status: str = Field(..., description="'ACKNOWLEDGED', 'RESOLVED', 'acknowledged', or 'resolved'")


AlertStatusUpdate = AlertStatusUpdateRequest
