"""
Monitoring & Telemetry Endpoints for DBSentinel API v1.
High-level per-user overview summary, historical time-series queries, and metric ingest.
"""
from typing import Dict, Any
from fastapi import APIRouter, Depends, Query, status

from backend.app.schemas.monitoring import (
    OverviewMetricsSummary,
    MetricsAggregationResponse,
    BatchMetricsIngestRequest,
)
from backend.app.services.metrics_service import metrics_service
from backend.app.core.dependencies import get_current_user

router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("/overview", response_model=OverviewMetricsSummary)
async def get_overview(current_user: Dict[str, Any] = Depends(get_current_user)):
    return await metrics_service.get_overview_summary(owner_id=_owner(current_user))


@router.get("/metrics/timeseries", response_model=MetricsAggregationResponse)
async def get_timeseries_metrics(
    target_id: str = Query(..., description="ID of the target server or database"),
    target_type: str = Query("database", description="Target type: database or server"),
    time_range: str = Query("1h", description="Time window: 15m, 1h, 6h, 24h, 7d"),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await metrics_service.get_historical_metrics(
        owner_id=_owner(current_user),
        target_id=target_id,
        target_type=target_type,
        time_range=time_range,
    )


@router.post("/metrics/ingest", status_code=status.HTTP_202_ACCEPTED)
async def ingest_metrics(
    payload: BatchMetricsIngestRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await metrics_service.ingest_metrics(payload, owner_id=_owner(current_user))
