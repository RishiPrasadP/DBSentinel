"""
Interactive Database Discovery, Schema/Index/Record Explorer, and Change Monitoring Endpoints.
All operations default to strict read-only inspection, validate identifiers/pagination bounds,
enforce owner_id multi-tenant isolation, and never expose credentials.
"""
import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query

from backend.app.core.dependencies import get_current_user, require_role
from backend.app.schemas.explorer import (
    ChangeMonitoringResponse,
    DatabaseDiscoveryResponse,
    DatabaseOverviewResponse,
    ExplorerConnectionSummary,
    IndexListResponse,
    ObjectListResponse,
    ObjectSchemaResponse,
    RecordDetailResponse,
    RecordListResponse,
)
from backend.app.services.change_monitoring_service import change_monitoring_service
from backend.app.services.discovery_service import discovery_service
from backend.app.services.exploration_service import exploration_service
from backend.app.services.index_service import index_service
from backend.app.services.record_service import record_service
from backend.app.services.schema_introspection_service import schema_introspection_service
from backend.app.services.security_service import security_service

logger = logging.getLogger("dbsentinel.api.explorer")
router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("/connections", response_model=List[ExplorerConnectionSummary])
async def list_explorer_connections(
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await discovery_service.list_explorer_connections(owner_id=_owner(current_user))


@router.get("/{connection_id}/discover", response_model=DatabaseDiscoveryResponse)
async def discover_connection_databases(
    connection_id: str,
    refresh: bool = Query(False, description="Force live re-discovery against target server"),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await discovery_service.discover_databases(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        refresh=refresh,
    )


@router.post("/{connection_id}/discover", response_model=DatabaseDiscoveryResponse)
async def refresh_connection_discovery(
    connection_id: str,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    owner_id = _owner(current_user)
    res = await discovery_service.discover_databases(
        connection_id=connection_id,
        owner_id=owner_id,
        refresh=True,
    )
    try:
        await security_service.log_audit_event(
            owner_id=owner_id,
            user_email=str(current_user.get("email") or ""),
            action="DATABASE_DISCOVERY_REFRESH",
            target_resource=f"connection:{connection_id}",
            details={"engine": res.engine, "discovered_count": len(res.databases), "status": res.connection_status},
        )
    except Exception as exc:
        logger.debug("Audit log skipped on discovery refresh: %s", exc)
    return res


@router.get("/{connection_id}/databases/{db_name}/overview", response_model=DatabaseOverviewResponse)
async def get_database_overview(
    connection_id: str,
    db_name: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await exploration_service.get_database_overview(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        database_name=db_name,
    )


@router.get("/{connection_id}/databases/{db_name}/objects", response_model=ObjectListResponse)
async def list_database_objects(
    connection_id: str,
    db_name: str,
    schema: Optional[str] = Query(None, description="Optional SQL schema filter"),
    search: Optional[str] = Query(None, description="Substring search filter on table/collection name"),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await exploration_service.list_objects(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        database_name=db_name,
        schema_name=schema,
        search=search,
    )


@router.get(
    "/{connection_id}/databases/{db_name}/objects/{object_name}/schema",
    response_model=ObjectSchemaResponse,
)
async def introspect_object_schema(
    connection_id: str,
    db_name: str,
    object_name: str,
    schema: Optional[str] = Query(None),
    sample_size: int = Query(100, ge=1, le=200),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await schema_introspection_service.introspect_schema(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        database_name=db_name,
        object_name=object_name,
        schema_name=schema,
        sample_size=sample_size,
    )


@router.get(
    "/{connection_id}/databases/{db_name}/objects/{object_name}/indexes",
    response_model=IndexListResponse,
)
async def list_object_indexes(
    connection_id: str,
    db_name: str,
    object_name: str,
    schema: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await index_service.list_indexes(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        database_name=db_name,
        object_name=object_name,
        schema_name=schema,
    )


@router.get(
    "/{connection_id}/databases/{db_name}/objects/{object_name}/records",
    response_model=RecordListResponse,
)
async def list_object_records(
    connection_id: str,
    db_name: str,
    object_name: str,
    schema: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query(None),
    sort_dir: str = Query("asc", pattern="^(asc|desc)$"),
    filter_field: Optional[str] = Query(None),
    filter_value: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await record_service.list_records(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        database_name=db_name,
        object_name=object_name,
        schema_name=schema,
        page=page,
        page_size=page_size,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
        filter_field=filter_field,
        filter_value=filter_value,
    )


@router.get(
    "/{connection_id}/databases/{db_name}/objects/{object_name}/records/{record_id}",
    response_model=RecordDetailResponse,
)
async def get_record_detail(
    connection_id: str,
    db_name: str,
    object_name: str,
    record_id: str,
    schema: Optional[str] = Query(None),
    pk_column: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await record_service.get_record_detail(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        database_name=db_name,
        object_name=object_name,
        record_id=record_id,
        schema_name=schema,
        pk_column=pk_column,
    )


@router.get("/{connection_id}/changes", response_model=ChangeMonitoringResponse)
async def get_connection_changes(
    connection_id: str,
    database_name: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return await change_monitoring_service.get_change_events(
        connection_id=connection_id,
        owner_id=_owner(current_user),
        database_name=database_name,
        limit=limit,
    )


@router.post("/{connection_id}/changes/snapshot", response_model=ChangeMonitoringResponse)
async def capture_change_snapshot(
    connection_id: str,
    database_name: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    owner_id = _owner(current_user)
    res = await change_monitoring_service.capture_snapshot(
        connection_id=connection_id,
        owner_id=owner_id,
        database_name=database_name,
    )
    try:
        await security_service.log_audit_event(
            owner_id=owner_id,
            user_email=str(current_user.get("email") or ""),
            action="EXPLORER_SNAPSHOT_CAPTURE",
            target_resource=f"connection:{connection_id}",
            details={"database_name": database_name, "events_count": len(res.events)},
        )
    except Exception as exc:
        logger.debug("Audit log skipped on snapshot capture: %s", exc)
    return res
