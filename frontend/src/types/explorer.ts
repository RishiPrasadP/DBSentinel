// TypeScript models for DBSentinel Database Discovery & Interactive Explorer

export interface ExplorerConnectionSummary {
  id: string;
  name: string;
  engine: string;
  version?: string | null;
  host: string;
  port: number;
  database_name: string;
  username?: string;
  ssl_enabled: boolean;
  has_connection_uri: boolean;
  environment: string;
  status: string;
  health: string;
  status_message?: string | null;
  discovered_count: number;
  last_discovered_at?: string | null;
}

export interface DiscoveredDatabaseItem {
  name: string;
  engine: string;
  accessible: boolean;
  size_bytes?: number | null;
  object_count?: number | null;
  schemas: string[];
  owner?: string | null;
  encoding?: string | null;
  is_empty?: boolean | null;
  access_note?: string | null;
}

export interface DatabaseDiscoveryResponse {
  connection_id: string;
  connection_name: string;
  engine: string;
  server_version?: string | null;
  host: string;
  port: number;
  connection_status: string;
  status_message: string;
  accessible_only: boolean;
  discovered_at: string;
  warnings: string[];
  databases: DiscoveredDatabaseItem[];
}

export interface DatabaseOverviewResponse {
  connection_id: string;
  database_name: string;
  engine: string;
  server_version?: string | null;
  schemas: string[];
  object_count: number;
  table_count: number;
  view_count: number;
  collection_count: number;
  total_size_bytes?: number | null;
  index_count: number;
  approx_records: number;
  warnings: string[];
  native_capabilities: Record<string, any>;
}

export interface ExplorerObjectItem {
  name: string;
  schema_name?: string | null;
  object_type: string;
  approx_rows?: number | null;
  size_bytes?: number | null;
  storage_size_bytes?: number | null;
  index_count?: number | null;
  engine_name?: string | null;
  has_validation_rules?: boolean | null;
  comment?: string | null;
}

export interface ObjectListResponse {
  connection_id: string;
  database_name: string;
  engine: string;
  schemas: string[];
  objects: ExplorerObjectItem[];
  warnings: string[];
}

export interface FieldTypeNode {
  path: string;
  name: string;
  types: string[];
  nullable: boolean;
  occurrence_count: number;
  sample_count: number;
  is_nested: boolean;
  is_array: boolean;
  array_element_types: string[];
  children: FieldTypeNode[];
}

export interface SqlColumnInfo {
  name: string;
  data_type: string;
  nullable: boolean;
  default_value?: string | null;
  ordinal_position?: number | null;
  is_primary_key: boolean;
  is_unique: boolean;
  is_foreign_key: boolean;
  max_length?: number | null;
  comment?: string | null;
}

export interface ForeignKeyRelationship {
  constraint_name: string;
  source_schema?: string | null;
  source_table: string;
  source_column: string;
  target_schema?: string | null;
  target_table: string;
  target_column: string;
  on_update?: string | null;
  on_delete?: string | null;
}

export interface ConstraintInfo {
  name: string;
  constraint_type: string;
  columns: string[];
  definition?: string | null;
}

export interface IndexInfo {
  name: string;
  columns: string[];
  key_spec: Record<string, any>;
  is_unique: boolean;
  is_primary: boolean;
  is_sparse?: boolean | null;
  index_type?: string | null;
  size_bytes?: number | null;
  definition?: string | null;
  partial_filter?: Record<string, any> | null;
}

export interface ObjectSchemaResponse {
  connection_id: string;
  database_name: string;
  schema_name?: string | null;
  object_name: string;
  object_type: string;
  engine: string;
  read_only: boolean;
  approx_count?: number | null;
  stats: Record<string, any>;
  columns: SqlColumnInfo[];
  fields: FieldTypeNode[];
  sampled_documents: number;
  validation_rules?: Record<string, any> | null;
  primary_keys: string[];
  foreign_keys: ForeignKeyRelationship[];
  constraints: ConstraintInfo[];
  indexes: IndexInfo[];
  warnings: string[];
}

export interface RecordListResponse {
  connection_id: string;
  database_name: string;
  schema_name?: string | null;
  object_name: string;
  engine: string;
  page: number;
  page_size: number;
  total_count?: number | null;
  is_approximate_total: boolean;
  has_next: boolean;
  primary_key_fields: string[];
  columns: string[];
  records: Record<string, any>[];
  warnings: string[];
}

export interface RecordDetailResponse {
  connection_id: string;
  database_name: string;
  schema_name?: string | null;
  object_name: string;
  engine: string;
  record_id: string;
  found: boolean;
  record: Record<string, any> | null;
  field_types: Record<string, string>;
}

export interface ChangeEventItem {
  id: string;
  operation_type: string;
  database_name?: string | null;
  object_name?: string | null;
  record_id?: string | null;
  timestamp?: string | null;
  executing_user?: string | null;
  before_value?: any;
  after_value?: any;
  detection_source: string;
  confidence: string;
  details: Record<string, any>;
}

export interface ChangeMonitoringResponse {
  connection_id: string;
  connection_name: string;
  engine: string;
  database_name?: string | null;
  monitoring_enabled: boolean;
  native_mechanisms: Array<{ name: string; enabled: boolean; details: string }>;
  honesty_notice: string;
  last_snapshot_at?: string | null;
  previous_snapshot_at?: string | null;
  events: ChangeEventItem[];
  warnings: string[];
}
