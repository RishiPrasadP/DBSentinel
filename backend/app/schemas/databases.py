"""
Database Pydantic Schemas for DBSentinel.
Matches both React frontend contract and modular database service schemas.
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any


class DatabaseCreateRequest(BaseModel):
    name: Optional[str] = None
    display_name: Optional[str] = None
    engine: str = Field(default="auto", description="PostgreSQL, MySQL, MariaDB, MongoDB, SQL Server, or auto")
    version: Optional[str] = "Latest"
    environment: str = "Production"
    description: Optional[str] = None
    tags: Optional[List[str]] = []
    host: str = "localhost"
    port: Optional[int] = None
    database_name: str = ""
    username: str = ""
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
    owner_id: Optional[str] = None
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
    has_connection_uri: bool = False
    monitoring_config: Dict[str, Any] = {}
    collection_interval_seconds: int = 5
    monitoring_status: str = "PENDING"
    status: str = "PENDING"
    health: str = "pending"
    is_stale: bool = False
    last_collected_at: Optional[Any] = None
    status_message: Optional[str] = "Database registered – Monitoring pending."
    size_gb: Optional[float] = None
    sizeGb: Optional[float] = None
    active_connections: Optional[int] = None
    activeConnections: Optional[int] = None
    max_connections: Optional[int] = None
    maxConnections: Optional[int] = None
    buffer_hit_ratio: Optional[float] = None
    bufferHitRatio: Optional[float] = None
    replication_lag_ms: Optional[float] = None
    replicationLagMs: Optional[float] = None
    qps: Optional[float] = None
    p95_latency_ms: Optional[float] = None
    created_at: Optional[Any] = None
    updated_at: Optional[Any] = None


class DatabaseMetricsPushRequest(BaseModel):
    active_connections: Optional[int] = None
    max_connections: Optional[int] = None
    size_gb: Optional[float] = None
    buffer_hit_ratio: Optional[float] = None
    replication_lag_ms: Optional[float] = None
    qps: Optional[float] = None
    p95_latency_ms: Optional[float] = None
    cpu_usage_percent: Optional[float] = None
    memory_usage_percent: Optional[float] = None
    storage_usage_percent: Optional[float] = None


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
    engine: str = "auto"
    host: str = "127.0.0.1"
    port: Optional[int] = None
    database_name: str = ""
    username: str = ""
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


class EngineDetectRequest(BaseModel):
    host: Optional[str] = "localhost"
    port: Optional[int] = None
    connection_uri: Optional[str] = None
    engine_hint: Optional[str] = None
    timeout_seconds: int = Field(default=3, ge=1, le=15)


class EngineDetectResponse(BaseModel):
    detected: bool
    engine: Optional[str] = None
    detection_method: str
    host: Optional[str] = None
    port: Optional[int] = None
    database_name: Optional[str] = None
    username: Optional[str] = None
    ssl_enabled: bool = False
    auth_source: Optional[str] = None
    details: str
