"""
Database Security Posture & Event Pydantic Schemas for DBSentinel.
Matches both React frontend contract and security service responses.
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


class SecurityFinding(BaseModel):
    id: str
    target_id: Optional[str] = None
    target_name: Optional[str] = None
    affected_target: Optional[str] = None
    engine: Optional[str] = None
    check_name: Optional[str] = None
    title: Optional[str] = None
    category: str = "Configuration"
    severity: str = "MEDIUM"  # CRITICAL, HIGH, MEDIUM, LOW
    status: Optional[str] = "OPEN"
    description: str = ""
    evidence: Optional[str] = None
    remediation: Optional[str] = None
    recommended_remediation: Optional[str] = None
    detected_at: Optional[Any] = None


class SecurityPostureResponse(BaseModel):
    overall_score: int = 100  # 0 to 100
    risk_level: Optional[str] = "LOW"
    status: Optional[str] = "HEALTHY"
    evaluated_databases: Optional[int] = 4
    evaluated_servers: Optional[int] = 2
    critical_findings: Optional[int] = 0
    high_findings: Optional[int] = 0
    medium_findings: Optional[int] = 0
    low_findings: Optional[int] = 0
    findings_count: Optional[Dict[str, int]] = {}
    findings: List[SecurityFinding] = []
    compliance_frameworks: Optional[Dict[str, str]] = {}
    last_scanned_at: Optional[Any] = None


class SecurityEventResponse(BaseModel):
    id: str
    event_type: str
    severity: str
    source_ip: str
    database: Optional[str] = None
    target_id: Optional[str] = None
    target_name: Optional[str] = None
    user_account: Optional[str] = None
    principal: Optional[str] = None
    description: Optional[str] = None
    details: Optional[str] = None
    detected_at: Optional[Any] = None
    timestamp: Optional[Any] = None
    formatted_time: Optional[str] = None
    action_taken: Optional[str] = None


SecurityEventItem = SecurityEventResponse


class AuditLogEntry(BaseModel):
    user_id: str
    user_email: str
    action: str
    target_resource: str
    ip_address: Optional[str] = None
    details: Dict[str, Any] = {}
    timestamp: Optional[Any] = None
