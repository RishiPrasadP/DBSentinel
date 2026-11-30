"""
Base Database Adapter Abstract Interface and Response Models for DBSentinel.
Standardizes test_connection, collect_metrics, inspect_users, inspect_sessions,
and evaluate_security across PostgreSQL, MySQL, MongoDB, and SQL Server.
"""
from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field


class ConnectionStepResult(BaseModel):
    step_name: str
    status: str  # success, failed, warning, skipped
    duration_ms: float
    details: Optional[str] = None


class PermissionAuditItem(BaseModel):
    permission: str
    granted: bool
    description: str
    required_for: Optional[str] = None


class TestConnectionResponse(BaseModel):
    success: bool
    summary: str
    server_version: Optional[str] = None
    latency_ms: Optional[float] = None
    total_duration_ms: Optional[float] = None
    steps: List[ConnectionStepResult] = []
    permissions: List[PermissionAuditItem] = []
    warnings: List[str] = []
    error: Optional[str] = None


class ConnectionTestResult(TestConnectionResponse):
    """Backward compatibility alias."""
    pass


class MetricsCollectionResult(BaseModel):
    timestamp: float
    active_connections: int
    max_connections: int
    connection_usage_percent: float
    qps: float
    tps: float
    avg_latency_ms: float
    p95_latency_ms: float
    p99_latency_ms: float
    buffer_cache_hit_ratio: float
    cpu_usage_percent: float
    memory_usage_percent: float
    disk_used_gb: float
    disk_total_gb: float
    disk_usage_percent: float
    slow_query_count: int
    deadlock_count: int
    replication_lag_seconds: float
    engine_specific: Dict[str, Any] = {}


class BaseDatabaseAdapter(ABC):
    """Abstract interface for target database engine adapters."""

    @abstractmethod
    async def test_connection(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        ssl_enabled: bool = False,
        timeout_seconds: int = 5,
        **kwargs: Any,
    ) -> TestConnectionResponse:
        """Perform real connection, authentication, and privilege validation."""
        pass

    @abstractmethod
    async def collect_metrics(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> MetricsCollectionResult:
        """Collect live database metrics (connections, QPS, latency, buffer hit ratio)."""
        pass

    @abstractmethod
    async def inspect_users(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> List[Dict[str, Any]]:
        """Inspect internal database users, roles, and privilege boundaries."""
        pass

    @abstractmethod
    async def inspect_sessions(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> List[Dict[str, Any]]:
        """Inspect active client sessions and waiting locks."""
        pass

    @abstractmethod
    async def evaluate_security(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> List[Dict[str, Any]]:
        """Perform engine-specific security posture evaluation."""
        pass
