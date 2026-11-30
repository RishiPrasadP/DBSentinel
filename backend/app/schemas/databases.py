"""
Database Pydantic Schemas for DBSentinel.
Matches both React frontend contract and modular database service schemas.
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any


class DatabaseCreateRequest(BaseModel):
    name: Optional[str] = None
    display_name: Optional[str] = None
    engine: str = Field(..., description="PostgreSQL, MySQL, MariaDB, MongoDB, or SQL Server")
    version: Optional[str] = "Latest"
    environment: str = "Production"
    description: Optional[str] = None
    tags: Optional[List[str]] = []
    host: str = "localhost"
    port: int = 5432
    database_name: str = "postgres"
    username: str = "postgres"
    password: Optional[str] = ""
    ssl_enabled: Optional[bool] = False
    ssl_mode: Optional[str] = "prefer"
    connection_uri: Optional[str] = None
    server_id: Optional[str] = None
    monitoring_config: Optional[Dict[str, Any]] = {}
    collection_interval_seconds: Optional[int] = 5


class DatabaseUpdateRequest(BaseModel):
    name: Optional[str] = None
    display_name: Optional[str] = None
    environment: Optional[str] = None
    server_id: Optional[str] = None
    host: Optional[str] = None
    port: Optional[int] = None
    database_name: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None
    ssl_enabled: Optional[bool] = None
    monitoring_config: Optional[Dict[str, Any]] = None
    collection_interval_seconds: Optional[int] = None
    status: Optional[str] = None
    max_connections: Optional[int] = None
    tags: Optional[List[str]] = None


class DatabaseResponse(BaseModel):
    id: str
    user_id: Optional[str] = None
    server_id: Optional[str] = None
    server_hostname: Optional[str] = None
    serverHostname: Optional[str] = None
    display_name: Optional[str] = None
    name: str = ""
    engine: str
    version: Optional[str] = None
    environment: str = "Production"
    description: Optional[str] = None
    tags: List[str] = []
    host: str = "localhost"
    port: int = 5432
    database_name: str = "postgres"
    username: str = "postgres"
    ssl_enabled: Optional[bool] = False
    ssl_mode: Optional[str] = None
    monitoring_config: Dict[str, Any] = {}
    collection_interval_seconds: int = 5
    status: str = "HEALTHY"
    health: str = "healthy"
    size_gb: float = 42.5
    sizeGb: float = 42.5
    active_connections: int = 15
    activeConnections: int = 15
    max_connections: int = 500
    maxConnections: int = 500
    buffer_hit_ratio: float = 99.4
    bufferHitRatio: float = 99.4
    replication_lag_ms: float = 0.0
    replicationLagMs: float = 0.0
    qps: float = 420.0
    p95_latency_ms: float = 1.45
    created_at: Optional[Any] = None
    updated_at: Optional[Any] = None


class TestStepResult(BaseModel):
    step: str
    status: str  # 'passed', 'failed', 'warning'
    message: str
    latency_ms: float


class PermissionCheckItem(BaseModel):
    permission: str
    granted: bool
    description: str
    resolution_hint: Optional[str] = None


class ConnectionTestRequest(BaseModel):
    engine: str
    host: str = "127.0.0.1"
    port: int = 5432
    database_name: str = "postgres"
    username: str = "postgres"
    password: Optional[str] = ""
    ssl_enabled: Optional[bool] = False
    ssl_mode: Optional[str] = "prefer"
    connection_uri: Optional[str] = None
    timeout_seconds: Optional[int] = 5


TestConnectionRequest = ConnectionTestRequest


class ConnectionTestResponse(BaseModel):
    success: bool
    summary: str
    steps: List[Any] = []
    permissions: List[Any] = []
    error: Optional[str] = None
