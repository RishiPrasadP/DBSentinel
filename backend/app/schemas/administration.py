"""
Database Administration Pydantic Schemas for DBSentinel.
Matches both React frontend contract and administration endpoints.
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any


class DatabaseUserAuditItem(BaseModel):
    id: Optional[str] = None
    username: str
    database: Optional[str] = None
    roles: Optional[List[str]] = None
    granted_roles: Optional[List[str]] = None
    is_superuser: bool = False
    has_superuser: bool = False
    account_locked: bool = False
    auth_method: str = "SCRAM-SHA-256"
    auth_type: str = "SCRAM-SHA-256"
    status: str = "active"
    last_login: Optional[str] = "2h ago"


DatabaseUserItem = DatabaseUserAuditItem


class ActiveSessionItem(BaseModel):
    session_id: Optional[str] = None
    pid: Optional[int] = None
    database: str
    username: str
    client_address: Optional[str] = None
    client_ip: Optional[str] = None
    application_name: Optional[str] = "DBSentinel"
    state: str = "active"
    query: Optional[str] = None
    current_query: Optional[str] = None
    duration_seconds: Optional[float] = 0.0
    duration_ms: Optional[float] = 0.0
    waiting_on_lock: bool = False


SessionInspectItem = ActiveSessionItem


class BackupCreateRequest(BaseModel):
    database_id: str
    backup_type: str = "full"
    storage_target: str = "s3_vault"
    retention_days: int = 30
    compression: bool = True


class BackupRecordResponse(BaseModel):
    id: str
    database_id: str
    database_name: str
    backup_type: str
    size_mb: float
    status: str = "completed"
    storage_location: str
    checksum_sha256: str
    created_at: Any
    completed_at: Optional[Any] = None


BackupResponse = BackupRecordResponse


class RestoreRequest(BaseModel):
    backup_id: str
    target_database_name: str
    point_in_time: Optional[float] = None
    confirm: bool = False


class SchemaChangeAuditItem(BaseModel):
    id: str
    database: str
    object_name: str
    operation: str
    executed_by: str
    ddl_statement: str
    execution_time_ms: float
    timestamp: float
