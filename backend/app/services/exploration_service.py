"""
Database Exploration Service for DBSentinel.
Retrieves database overviews, schemas, tables, views, and collections cleanly via target adapters.
"""
import logging
from typing import Optional

from backend.app.core.exceptions import DBSentinelException, TargetConnectionException
from backend.app.schemas.explorer import DatabaseOverviewResponse, ObjectListResponse
from backend.app.services.connection_resolver import (
    classify_connection_error,
    resolve_connection_config,
)
from backend.app.services.database_service import database_service

logger = logging.getLogger("dbsentinel.explorer")


async def run_adapter_call(connection_id: str, owner_id: str, fn_name: str, *args, **kwargs):
    """Shared safe adapter invocation helper with consistent auth/permission/timeout error mapping."""
    conn_cfg = await resolve_connection_config(connection_id, owner_id)
    adapter = database_service.get_adapter(conn_cfg["engine"])
    fn = getattr(adapter, fn_name)
    try:
        return conn_cfg, await fn(conn_cfg, *args, **kwargs)
    except DBSentinelException:
        raise
    except NotImplementedError as exc:
        raise DBSentinelException(status_code=501, detail=str(exc)) from exc
    except Exception as exc:
        err_status, clean_msg = classify_connection_error(exc)
        logger.warning(
            "Explorer call failed op=%s connection_id=%s engine=%s status=%s: %s",
            fn_name,
            connection_id,
            conn_cfg["engine"],
            err_status,
            clean_msg,
        )
        if err_status in ("auth_failed", "permission_restricted"):
            raise DBSentinelException(status_code=403, detail=clean_msg) from exc
        raise TargetConnectionException(clean_msg, target=f"{conn_cfg['host']}:{conn_cfg['port']}") from exc


class ExplorationService:
    async def get_database_overview(
        self, connection_id: str, owner_id: str, database_name: str
    ) -> DatabaseOverviewResponse:
        _, raw = await run_adapter_call(
            connection_id, owner_id, "get_database_overview", database_name
        )
        return DatabaseOverviewResponse(connection_id=connection_id, **raw)

    async def list_objects(
        self,
        connection_id: str,
        owner_id: str,
        database_name: str,
        schema_name: Optional[str] = None,
        search: Optional[str] = None,
    ) -> ObjectListResponse:
        _, raw = await run_adapter_call(
            connection_id, owner_id, "list_objects", database_name, schema_name=schema_name
        )
        objs = raw.get("objects", [])
        if search and search.strip():
            term = search.strip().lower()
            objs = [
                o
                for o in objs
                if term in (o.get("name") or "").lower()
                or term in (o.get("schema_name") or "").lower()
            ]
        return ObjectListResponse(
            connection_id=connection_id,
            database_name=raw["database_name"],
            engine=raw["engine"],
            schemas=raw.get("schemas", []),
            objects=objs,
            warnings=raw.get("warnings", []),
        )


exploration_service = ExplorationService()
