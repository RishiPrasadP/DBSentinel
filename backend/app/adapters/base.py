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

    async def discover_databases(self, conn_cfg: Dict[str, Any]) -> Dict[str, Any]:
        """Discover all databases accessible to the configured account."""
        raise NotImplementedError("Database discovery is not implemented for this engine.")

    async def get_database_overview(self, conn_cfg: Dict[str, Any], database_name: str) -> Dict[str, Any]:
        """Retrieve overview statistics for a specific discovered database."""
        raise NotImplementedError("Database overview is not implemented for this engine.")

    async def list_objects(
        self, conn_cfg: Dict[str, Any], database_name: str, schema_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """List tables, views, schemas, or collections inside a database."""
        raise NotImplementedError("Object exploration is not implemented for this engine.")

    async def introspect_schema(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
        sample_size: int = 100,
    ) -> Dict[str, Any]:
        """Inspect columns, inferred document fields, validation rules, constraints, and relationships."""
        raise NotImplementedError("Schema introspection is not implemented for this engine.")

    async def list_indexes(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """List indexes defined on a table or collection."""
        raise NotImplementedError("Index inspection is not implemented for this engine.")

    async def fetch_records(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
        page: int = 1,
        page_size: int = 25,
        search: Optional[str] = None,
        sort_by: Optional[str] = None,
        sort_dir: str = "asc",
        filter_field: Optional[str] = None,
        filter_value: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Retrieve paginated read-only records or documents with safe filtering and sorting."""
        raise NotImplementedError("Record exploration is not implemented for this engine.")

    async def fetch_record_detail(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        record_id: str,
        schema_name: Optional[str] = None,
        pk_column: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Retrieve a complete single document or row record by identifier."""
        raise NotImplementedError("Record detail lookup is not implemented for this engine.")

    async def collect_change_events(
        self,
        conn_cfg: Dict[str, Any],
        database_name: Optional[str] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        """Inspect native change streams, profiler/audit events, or write-activity metrics."""
        raise NotImplementedError("Native change monitoring is not implemented for this engine.")
