"""
Document & Row Retrieval Service for DBSentinel.
Provides strictly read-only, bounded, parameterized pagination and full single-record JSON inspection.
"""
from typing import Optional

from backend.app.schemas.explorer import RecordDetailResponse, RecordListResponse
from backend.app.services.exploration_service import run_adapter_call


class RecordService:
    async def list_records(
        self,
        connection_id: str,
        owner_id: str,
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
    ) -> RecordListResponse:
        _, raw = await run_adapter_call(
            connection_id,
            owner_id,
            "fetch_records",
            database_name,
            object_name,
            schema_name=schema_name,
            page=page,
            page_size=page_size,
            search=search,
            sort_by=sort_by,
            sort_dir=sort_dir,
            filter_field=filter_field,
            filter_value=filter_value,
        )
        return RecordListResponse(connection_id=connection_id, **raw)

    async def get_record_detail(
        self,
        connection_id: str,
        owner_id: str,
        database_name: str,
        object_name: str,
        record_id: str,
        schema_name: Optional[str] = None,
        pk_column: Optional[str] = None,
    ) -> RecordDetailResponse:
        _, raw = await run_adapter_call(
            connection_id,
            owner_id,
            "fetch_record_detail",
            database_name,
            object_name,
            record_id,
            schema_name=schema_name,
            pk_column=pk_column,
        )
        return RecordDetailResponse(connection_id=connection_id, **raw)


record_service = RecordService()
