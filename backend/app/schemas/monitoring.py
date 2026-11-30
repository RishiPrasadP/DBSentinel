"""
Monitoring & Telemetry Pydantic Schemas for DBSentinel.
Supports time-series points, batch agent telemetry ingestion, and overview KPIs.
"""
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


class SystemMetricPayload(BaseModel):
    cpu_percent: float = Field(..., ge=0, le=100)
    memory_percent: float = Field(..., ge=0, le=100)
    memory_used_gb: float = Field(..., ge=0)
    memory_total_gb: float = Field(..., ge=0)
    disk_percent: float = Field(..., ge=0, le=100)
    disk_iops: Optional[float] = 0.0
    network_in_mbps: Optional[float] = 0.0
    network_out_mbps: Optional[float] = 0.0
    uptime_seconds: Optional[int] = 0


class DatabaseMetricPayload(BaseModel):
    available: bool = True
    active_connections: int = Field(..., ge=0)
    max_connections: int = Field(..., ge=1)
    qps: float = Field(..., ge=0)
    p95_latency_ms: float = Field(..., ge=0)
    p99_latency_ms: Optional[float] = 0.0
    buffer_cache_hit_ratio: float = Field(..., ge=0, le=100)
    database_size_gb: float = Field(..., ge=0)
    slow_queries_count: Optional[int] = 0
    active_locks_count: Optional[int] = 0
    deadlocks_count: Optional[int] = 0
    replication_lag_ms: Optional[float] = 0.0


class MetricIngestRequest(BaseModel):
    server_id: Optional[str] = None
    database_id: Optional[str] = None
    timestamp: Optional[Any] = None
    system: Optional[SystemMetricPayload] = None
    database: Optional[DatabaseMetricPayload] = None


class BatchMetricsIngestRequest(BaseModel):
    agent_token: Optional[str] = None
    server_id: Optional[str] = None
    metrics: List[MetricIngestRequest] = []


MetricBatchRequest = BatchMetricsIngestRequest


class MetricDataPoint(BaseModel):
    timestamp: Any
    cpu_percent: Optional[float] = 0.0
    memory_percent: Optional[float] = 0.0
    active_connections: Optional[int] = 0
    qps: Optional[float] = 0.0
    latency_ms: Optional[float] = 0.0


class MetricsAggregationResponse(BaseModel):
    target_id: str
    target_type: str = "database"
    time_range: str = "1h"
    start_time: Any
    end_time: Any
    points: List[MetricDataPoint] = []


class OverviewMetricsSummary(BaseModel):
    total_instances: int = 0
    healthy_instances: int = 0
    warning_instances: int = 0
    critical_instances: int = 0
    total_servers: int = 0
    online_servers: int = 0
    active_connections: int = 0
    avg_query_latency_ms: float = 0.0
    database_cpu_percent: float = 0.0
    memory_usage_percent: float = 0.0
    storage_usage_percent: float = 0.0
    active_alerts: int = 0
