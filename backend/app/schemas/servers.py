"""
Host Server Pydantic Schemas for DBSentinel.
Matches both React frontend contract and server service endpoints.
"""
from pydantic import BaseModel
from typing import Optional, List, Dict, Any


class ServerCreateRequest(BaseModel):
    hostname: str
    ip_address: str
    display_name: Optional[str] = None
    os: Optional[str] = "Linux"
    os_type: Optional[str] = "Ubuntu"
    os_version: Optional[str] = "24.04 LTS"
    region: Optional[str] = None
    environment: str = "Production"
    description: Optional[str] = None
    tags: Optional[List[str]] = []
    access_method: Optional[str] = "agent"
    ssh_port: Optional[int] = 22
    ssh_user: Optional[str] = None
    cpu_cores: Optional[int] = None
    ram_total_gb: Optional[float] = None
    disk_total_gb: Optional[float] = None


class ServerUpdateRequest(BaseModel):
    display_name: Optional[str] = None
    hostname: Optional[str] = None
    ip_address: Optional[str] = None
    region: Optional[str] = None
    os: Optional[str] = None
    os_version: Optional[str] = None
    environment: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None
    is_active: Optional[bool] = None
    cpu_cores: Optional[int] = None
    ram_total_gb: Optional[float] = None
    disk_total_gb: Optional[float] = None


class ServerHeartbeatRequest(BaseModel):
    cpu_usage_percent: Optional[float] = None
    ram_usage_percent: Optional[float] = None
    disk_usage_percent: Optional[float] = None
    disk_used_gb: Optional[float] = None
    agent_version: Optional[str] = None
    uptime_seconds: Optional[int] = None


class ServerResponse(BaseModel):
    id: str
    owner_id: Optional[str] = None
    user_id: Optional[str] = None
    organization_id: Optional[str] = None
    display_name: Optional[str] = None
    hostname: str
    ip_address: str
    ipAddress: str
    region: Optional[str] = None
    os: Optional[str] = "Linux"
    os_type: Optional[str] = None
    os_version: Optional[str] = None
    environment: str = "Production"
    description: Optional[str] = None
    tags: List[str] = []
    access_method: str = "agent"
    agent_token: Optional[str] = None
    agent_status: str = "PENDING"
    agentStatus: str = "pending"
    collector_connected: bool = False
    is_stale: bool = False
    status_message: Optional[str] = "Server registered – Collector not connected."
    agent_version: Optional[str] = None
    agentVersion: Optional[str] = None
    last_heartbeat: Optional[Any] = None
    lastHeartbeat: Optional[str] = None
    cpu_cores: Optional[int] = None
    cpuCores: Optional[int] = None
    cpu_usage_percent: Optional[float] = None
    cpuUsagePercent: Optional[float] = None
    ram_total_gb: Optional[float] = None
    total_memory_gb: Optional[float] = None
    ram_usage_percent: Optional[float] = None
    ramUsagePercent: Optional[float] = None
    disk_total_gb: Optional[float] = None
    disk_used_gb: Optional[float] = None
    disk_usage_percent: Optional[float] = None
    diskUsagePercent: Optional[float] = None
    database_count: int = 0
    active_alerts_count: int = 0
    critical_alerts_count: int = 0
    created_at: Optional[Any] = None
    updated_at: Optional[Any] = None


class ServerDetailResponse(ServerResponse):
    databases: List[Dict[str, Any]] = []
