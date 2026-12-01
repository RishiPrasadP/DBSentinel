"""
Database Security Posture & Event Pydantic Schemas for DBSentinel.
Matches both React frontend contract and security service responses.
"""
from pydantic import BaseModel
from typing import Optional, List, Dict, Any


class SecurityFinding(BaseModel):
    id: str
    target_id: Optional[str] = None
    target_name: Optional[str] = None
    affected_target: Optional[str] = None
    engine: Optional[str] = None
    check_name: Optional[str] = None
    title: Optional[str] = None
    category: str = "Configuration"
    severity: str = "MEDIUM"
    status: Optional[str] = "OPEN"
    description: str = ""
    evidence: Optional[str] = None
    remediation: Optional[str] = None
    recommended_remediation: Optional[str] = None
    detected_at: Optional[Any] = None


class SecurityPostureResponse(BaseModel):
    overall_score: Optional[int] = None
    risk_level: Optional[str] = None
    status: Optional[str] = None
    has_data: bool = False
    evaluated_databases: int = 0
    evaluated_servers: int = 0
    failed_logins_24h: int = 0
    privileged_accounts: int = 0
    critical_findings: int = 0
    high_findings: int = 0
    medium_findings: int = 0
    low_findings: int = 0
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
    id: Optional[str] = None
    user_id: Optional[str] = None
    user_email: Optional[str] = None
    actor: Optional[str] = None
    action: str
    category: Optional[str] = "EVENT"
    target_resource: Optional[str] = None
    database_name: Optional[str] = None
    database_id: Optional[str] = None
    ip_address: Optional[str] = None
    result: Optional[str] = "SUCCESS"
    severity: Optional[str] = "low"
    details: Dict[str, Any] = {}
    timestamp: Optional[Any] = None
