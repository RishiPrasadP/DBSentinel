"""
Schema Introspection Service for DBSentinel.
Retrieves SQL columns/PK/FK/constraints/relationships and MongoDB inferred field trees + validation rules.
"""
from typing import Optional

from backend.app.schemas.explorer import ObjectSchemaResponse
from backend.app.services.exploration_service import run_adapter_call


class SchemaIntrospectionService:
    async def introspect_schema(
        self,
        connection_id: str,
        owner_id: str,
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
        sample_size: int = 100,
    ) -> ObjectSchemaResponse:
        _, raw = await run_adapter_call(
            connection_id,
            owner_id,
            "introspect_schema",
            database_name,
            object_name,
            schema_name=schema_name,
            sample_size=sample_size,
        )
        return ObjectSchemaResponse(connection_id=connection_id, **raw)


schema_introspection_service = SchemaIntrospectionService()
