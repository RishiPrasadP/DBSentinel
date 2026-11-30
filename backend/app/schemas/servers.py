"""
Host Server Pydantic Schemas for DBSentinel.
Matches both React frontend contract and server service endpoints.
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any


class ServerCreateRequest(BaseModel):
    hostname: str
    ip_address: str
    display_name: Optional[str] = None
    os: Optional[str] = "Linux"
    os_type: Optional[str] = "Ubuntu"
    os_version: Optional[str] = "24.04 LTS"
    environment: str = "Production"
    description: Optional[str] = None
    tags: Optional[List[str]] = []
    access_method: Optional[str] = "agent"
    ssh_port: Optional[int] = 22
    ssh_user: Optional[str] = "sentinel"
    cpu_cores: Optional[int] = 8
    ram_total_gb: Optional[float] = 32.0
    disk_total_gb: Optional[float] = 500.0


class ServerUpdateRequest(BaseModel):
    display_name: Optional[str] = None
    hostname: Optional[str] = None
    ip_address: Optional[str] = None
    os: Optional[str] = None
    os_version: Optional[str] = None
    environment: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None
    is_active: Optional[bool] = None
    cpu_cores: Optional[int] = None
    ram_total_gb: Optional[float] = None
    disk_total_gb: Optional[float] = None


class ServerResponse(BaseModel):
    id: str
    user_id: Optional[str] = None
    organization_id: Optional[str] = None
    display_name: Optional[str] = None
    hostname: str
    ip_address: str
    ipAddress: str  # Frontend camelCase
    os: Optional[str] = "Linux"
    os_type: Optional[str] = "Ubuntu"
    os_version: Optional[str] = "24.04 LTS"
    environment: str = "Production"
    description: Optional[str] = None
    tags: List[str] = []
    access_method: str = "agent"
    agent_token: Optional[str] = None
    agent_status: str = "ONLINE"
    agentStatus: str = "ONLINE"  # Frontend camelCase
    agent_version: Optional[str] = "v2.4.1"
    agentVersion: Optional[str] = "v2.4.1"  # Frontend camelCase
    last_heartbeat: Optional[Any] = None
    lastHeartbeat: Optional[str] = "1s ago"
    cpu_cores: int = 8
    cpuCores: int = 8
    cpu_usage_percent: float = 24.5
    cpuUsagePercent: float = 24.5
    ram_total_gb: float = 32.0
    total_memory_gb: float = 32.0
    ram_usage_percent: float = 68.2
    ramUsagePercent: float = 68.2
    disk_total_gb: float = 500.0
    disk_used_gb: float = 142.5
    disk_usage_percent: float = 28.5
    diskUsagePercent: float = 28.5
    active_alerts_count: int = 0
    critical_alerts_count: int = 0
    created_at: Optional[Any] = None
    updated_at: Optional[Any] = None


class ServerDetailResponse(ServerResponse):
    databases: List[Dict[str, Any]] = []
