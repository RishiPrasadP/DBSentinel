"""
Pydantic Schemas for Database Discovery, Interactive Explorer, Schema Introspection,
Index Inspection, Record Viewing, and Change Monitoring.
"""
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ExplorerConnectionSummary(BaseModel):
    id: str
    name: str
    engine: str
    version: Optional[str] = None
    host: str
    port: int
    database_name: str
    username: Optional[str] = ""
    ssl_enabled: bool = False
    has_connection_uri: bool = False
    environment: str = "Production"
    status: str = "PENDING"
    health: str = "pending"
    status_message: Optional[str] = None
    discovered_count: int = 0
    last_discovered_at: Optional[Any] = None


class DiscoveredDatabaseItem(BaseModel):
    name: str
    engine: str
    accessible: bool = True
    size_bytes: Optional[int] = None
    object_count: Optional[int] = None
    schemas: List[str] = []
    owner: Optional[str] = None
    encoding: Optional[str] = None
    is_empty: Optional[bool] = None
    access_note: Optional[str] = None


class DatabaseDiscoveryResponse(BaseModel):
    connection_id: str
    connection_name: str
    engine: str
    server_version: Optional[str] = None
    host: str
    port: int
    connection_status: str  # connected, auth_failed, permission_restricted, unreachable, timeout
    status_message: str
    accessible_only: bool = True
    discovered_at: Any
    warnings: List[str] = []
    databases: List[DiscoveredDatabaseItem] = []


class DatabaseOverviewResponse(BaseModel):
    connection_id: str
    database_name: str
    engine: str
    server_version: Optional[str] = None
    schemas: List[str] = []
    object_count: int = 0
    table_count: int = 0
    view_count: int = 0
    collection_count: int = 0
    total_size_bytes: Optional[int] = None
    index_count: int = 0
    approx_records: int = 0
    warnings: List[str] = []
    native_capabilities: Dict[str, Any] = {}


class ExplorerObjectItem(BaseModel):
    name: str
    schema_name: Optional[str] = None
    object_type: str  # collection, table, view, capped_collection
    approx_rows: Optional[int] = None
    size_bytes: Optional[int] = None
    storage_size_bytes: Optional[int] = None
    index_count: Optional[int] = None
    engine_name: Optional[str] = None
    has_validation_rules: Optional[bool] = None
    comment: Optional[str] = None


class ObjectListResponse(BaseModel):
    connection_id: str
    database_name: str
    engine: str
    schemas: List[str] = []
    objects: List[ExplorerObjectItem] = []
    warnings: List[str] = []


class FieldTypeNode(BaseModel):
    path: str
    name: str
    types: List[str] = []
    nullable: bool = False
    occurrence_count: int = 0
    sample_count: int = 0
    is_nested: bool = False
    is_array: bool = False
    array_element_types: List[str] = []
    children: List["FieldTypeNode"] = []


class SqlColumnInfo(BaseModel):
    name: str
    data_type: str
    nullable: bool = True
    default_value: Optional[str] = None
    ordinal_position: Optional[int] = None
    is_primary_key: bool = False
    is_unique: bool = False
    is_foreign_key: bool = False
    max_length: Optional[int] = None
    comment: Optional[str] = None


class ForeignKeyRelationship(BaseModel):
    constraint_name: str
    source_schema: Optional[str] = None
    source_table: str
    source_column: str
    target_schema: Optional[str] = None
    target_table: str
    target_column: str
    on_update: Optional[str] = None
    on_delete: Optional[str] = None


class ConstraintInfo(BaseModel):
    name: str
    constraint_type: str  # PRIMARY KEY, FOREIGN KEY, UNIQUE, CHECK
    columns: List[str] = []
    definition: Optional[str] = None


class IndexInfo(BaseModel):
    name: str
    columns: List[str] = []
    key_spec: Dict[str, Any] = {}
    is_unique: bool = False
    is_primary: bool = False
    is_sparse: Optional[bool] = None
    index_type: Optional[str] = None
    size_bytes: Optional[int] = None
    definition: Optional[str] = None
    partial_filter: Optional[Dict[str, Any]] = None


class ObjectSchemaResponse(BaseModel):
    connection_id: str
    database_name: str
    schema_name: Optional[str] = None
    object_name: str
    object_type: str
    engine: str
    read_only: bool = True
    approx_count: Optional[int] = None
    stats: Dict[str, Any] = {}
    columns: List[SqlColumnInfo] = []
    fields: List[FieldTypeNode] = []
    sampled_documents: int = 0
    validation_rules: Optional[Dict[str, Any]] = None
    primary_keys: List[str] = []
    foreign_keys: List[ForeignKeyRelationship] = []
    constraints: List[ConstraintInfo] = []
    indexes: List[IndexInfo] = []
    warnings: List[str] = []


class IndexListResponse(BaseModel):
    connection_id: str
    database_name: str
    schema_name: Optional[str] = None
    object_name: str
    engine: str
    indexes: List[IndexInfo] = []


class RecordListResponse(BaseModel):
    connection_id: str
    database_name: str
    schema_name: Optional[str] = None
    object_name: str
    engine: str
    page: int = 1
    page_size: int = 25
    total_count: Optional[int] = None
    is_approximate_total: bool = False
    has_next: bool = False
    primary_key_fields: List[str] = []
    columns: List[str] = []
    records: List[Dict[str, Any]] = []
    warnings: List[str] = []


class RecordDetailResponse(BaseModel):
    connection_id: str
    database_name: str
    schema_name: Optional[str] = None
    object_name: str
    engine: str
    record_id: str
    found: bool = True
    record: Optional[Dict[str, Any]] = None
    field_types: Dict[str, str] = {}


class ChangeEventItem(BaseModel):
    id: str
    operation_type: str  # INSERT, UPDATE, DELETE, DATABASE_CREATE, DATABASE_DROP, OBJECT_CREATE, OBJECT_DROP, SCHEMA_CHANGE, INDEX_CHANGE, DML_SUMMARY
    database_name: Optional[str] = None
    object_name: Optional[str] = None
    record_id: Optional[str] = None
    timestamp: Optional[Any] = None
    executing_user: Optional[str] = None
    before_value: Optional[Any] = None
    after_value: Optional[Any] = None
    detection_source: str  # native_change_stream, native_oplog, native_profiler, native_pg_stat, native_perf_schema, snapshot_diff
    confidence: str = "observed"  # observed_native, observed_snapshot_diff
    details: Dict[str, Any] = {}


class ChangeMonitoringResponse(BaseModel):
    connection_id: str
    connection_name: str
    engine: str
    database_name: Optional[str] = None
    monitoring_enabled: bool = False
    native_mechanisms: List[Dict[str, Any]] = []
    honesty_notice: str
    last_snapshot_at: Optional[Any] = None
    previous_snapshot_at: Optional[Any] = None
    events: List[ChangeEventItem] = []
    warnings: List[str] = []
