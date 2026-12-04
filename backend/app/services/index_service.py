"""
Index Inspection Service for DBSentinel.
"""
from typing import Optional

from backend.app.schemas.explorer import IndexListResponse
from backend.app.services.exploration_service import run_adapter_call


class IndexService:
    async def list_indexes(
        self,
        connection_id: str,
        owner_id: str,
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
    ) -> IndexListResponse:
        conn_cfg, indexes = await run_adapter_call(
            connection_id,
            owner_id,
            "list_indexes",
            database_name,
            object_name,
            schema_name=schema_name,
        )
        return IndexListResponse(
            connection_id=connection_id,
            database_name=database_name,
            schema_name=schema_name,
            object_name=object_name,
            engine=conn_cfg["engine"],
            indexes=indexes,
        )


index_service = IndexService()
