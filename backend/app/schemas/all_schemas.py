from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List, Dict, Any

# --- Auth Schemas ---
class UserRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    organization: Optional[str] = None
    password: str = Field(..., min_length=8)
    confirm_password: str = Field(..., min_length=8)
    terms_accepted: bool = True

class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str

class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8)
    confirm_password: str = Field(..., min_length=8)

class UserResponse(BaseModel):
    id: str
    full_name: str
    email: str
    organization: Optional[str] = None
    is_verified: bool
    role: str
    created_at: float

class AuthResponse(BaseModel):
    success: bool
    access_token: str
    token_type: str = "Bearer"
    user: UserResponse
    message: Optional[str] = None

# --- Database Schemas ---
class DatabaseCreateRequest(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=100)
    engine: str # PostgreSQL, MySQL, MariaDB, MongoDB, SQL Server
    version: Optional[str] = "Latest"
    environment: str = "Production"
    description: Optional[str] = None
    tags: Optional[List[str]] = []
    host: str
    port: int
    database_name: str
    username: str
    password: Optional[str] = ""
    ssl_mode: Optional[str] = "prefer"
    connection_uri: Optional[str] = None
    server_id: Optional[str] = None
    monitoring_config: Optional[Dict[str, Any]] = {}
    collection_interval_seconds: Optional[int] = 5

class DatabaseUpdateRequest(BaseModel):
    display_name: Optional[str] = None
    environment: Optional[str] = None
    server_id: Optional[str] = None
    monitoring_config: Optional[Dict[str, Any]] = None
    collection_interval_seconds: Optional[int] = None
    status: Optional[str] = None

class DatabaseResponse(BaseModel):
    id: str
    user_id: str
    server_id: Optional[str] = None
    server_hostname: Optional[str] = None
    display_name: str
    name: str # alias for compatibility
    engine: str
    version: Optional[str] = None
    environment: str
    description: Optional[str] = None
    tags: List[str] = []
    host: str
    port: int
    database_name: str
    username: str
    ssl_mode: Optional[str] = None
    monitoring_config: Dict[str, Any] = {}
    collection_interval_seconds: int = 5
    status: str
    health: str
    size_gb: float = 0.0
    sizeGb: float = 0.0 # frontend camelCase compatibility
    active_connections: int = 0
    activeConnections: int = 0 # camelCase compatibility
    max_connections: int = 500
    maxConnections: int = 500 # camelCase compatibility
    buffer_hit_ratio: float = 99.4
    bufferHitRatio: float = 99.4 # camelCase compatibility
    replication_lag_ms: float = 0.0
    replicationLagMs: float = 0.0 # camelCase compatibility
    qps: float = 0.0
    p95_latency_ms: float = 0.0
    created_at: float
    updated_at: float

class TestStepResult(BaseModel):
    step: str
    status: str # 'passed', 'failed', 'warning'
    message: str
    latency_ms: float

class PermissionCheckItem(BaseModel):
    permission: str
    granted: bool
    description: str
    resolution_hint: Optional[str] = None

class ConnectionTestRequest(BaseModel):
    engine: str
    host: str
    port: int
    database_name: str
    username: str
    password: Optional[str] = ""
    ssl_mode: Optional[str] = "prefer"
    connection_uri: Optional[str] = None

class ConnectionTestResponse(BaseModel):
    success: bool
    summary: str
    steps: List[TestStepResult]
    permissions: List[PermissionCheckItem]
    error: Optional[str] = None

# --- Server Schemas ---
class ServerCreateRequest(BaseModel):
    display_name: str
    hostname: str
    ip_address: str
    os_type: str # Ubuntu, Debian, RHEL, CentOS, Windows
    os_version: Optional[str] = None
    environment: str = "Production"
    description: Optional[str] = None
    tags: Optional[List[str]] = []
    access_method: Optional[str] = "agent"
    ssh_port: Optional[int] = 22
    ssh_user: Optional[str] = "sentinel"

class ServerResponse(BaseModel):
    id: str
    user_id: str
    display_name: str
    hostname: str
    ip_address: str
    ipAddress: str # camelCase alias
    os_type: str
    os_version: Optional[str] = None
    environment: str
    description: Optional[str] = None
    tags: List[str] = []
    access_method: str
    agent_token: str
    agent_status: str
    agentStatus: str # camelCase alias
    agent_version: Optional[str] = None
    agentVersion: Optional[str] = None # camelCase alias
    last_heartbeat: Optional[float] = None
    lastHeartbeat: Optional[str] = "Just now" # formatted alias
    cpu_cores: int = 8
    cpuCores: int = 8 # camelCase alias
    total_memory_gb: float = 32.0
    totalMemoryGb: float = 32.0 # camelCase alias
    health: str = "healthy"
    cpu_usage_percent: float = 20.0
    cpuUsagePercent: float = 20.0 # camelCase alias
    ram_usage_percent: float = 40.0
    ramUsagePercent: float = 40.0 # camelCase alias
    disk_usage_percent: float = 35.0
    diskUsagePercent: float = 35.0 # camelCase alias
    database_count: int = 0
    databaseCount: int = 0 # camelCase alias
    created_at: float

class AgentHeartbeatRequest(BaseModel):
    agent_token: str
    cpu_usage_percent: float
    ram_usage_percent: float
    disk_usage_percent: float
    agent_version: Optional[str] = "v2.4.1"
