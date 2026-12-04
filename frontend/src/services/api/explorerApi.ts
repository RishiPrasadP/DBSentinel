import { apiClient } from './apiClient';
import {
  ChangeMonitoringResponse,
  DatabaseDiscoveryResponse,
  DatabaseOverviewResponse,
  ExplorerConnectionSummary,
  IndexInfo,
  ObjectListResponse,
  ObjectSchemaResponse,
  RecordDetailResponse,
  RecordListResponse,
} from '@/types/explorer';

export interface EngineDetectResponse {
  detected: boolean;
  engine: string | null;
  detection_method: string;
  host?: string | null;
  port?: number | null;
  database_name?: string | null;
  username?: string | null;
  ssl_enabled: boolean;
  auth_source?: string | null;
  details: string;
}

export const explorerApi = {
  detectEngine(payload: {
    host?: string;
    port?: number;
    connection_uri?: string;
    engine_hint?: string;
  }) {
    return apiClient.post<EngineDetectResponse>('/databases/detect-engine', payload);
  },

  listConnections() {
    return apiClient.get<ExplorerConnectionSummary[]>('/explorer/connections');
  },

  discoverDatabases(connectionId: string, refresh = false) {
    if (refresh) {
      return apiClient.post<DatabaseDiscoveryResponse>(
        `/explorer/${encodeURIComponent(connectionId)}/discover`,
        {}
      );
    }
    return apiClient.get<DatabaseDiscoveryResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/discover`
    );
  },

  getDatabaseOverview(connectionId: string, dbName: string) {
    return apiClient.get<DatabaseOverviewResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/databases/${encodeURIComponent(dbName)}/overview`
    );
  },

  listObjects(connectionId: string, dbName: string, schema?: string, search?: string) {
    const params = new URLSearchParams();
    if (schema) params.set('schema', schema);
    if (search) params.set('search', search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiClient.get<ObjectListResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/databases/${encodeURIComponent(dbName)}/objects${qs}`
    );
  },

  getObjectSchema(connectionId: string, dbName: string, objectName: string, schema?: string) {
    const qs = schema ? `?schema=${encodeURIComponent(schema)}` : '';
    return apiClient.get<ObjectSchemaResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/databases/${encodeURIComponent(
        dbName
      )}/objects/${encodeURIComponent(objectName)}/schema${qs}`
    );
  },

  listIndexes(connectionId: string, dbName: string, objectName: string, schema?: string) {
    const qs = schema ? `?schema=${encodeURIComponent(schema)}` : '';
    return apiClient.get<{ indexes: IndexInfo[] }>(
      `/explorer/${encodeURIComponent(connectionId)}/databases/${encodeURIComponent(
        dbName
      )}/objects/${encodeURIComponent(objectName)}/indexes${qs}`
    );
  },

  listRecords(
    connectionId: string,
    dbName: string,
    objectName: string,
    opts: {
      schema?: string;
      page?: number;
      page_size?: number;
      search?: string;
      sort_by?: string;
      sort_dir?: 'asc' | 'desc';
      filter_field?: string;
      filter_value?: string;
    } = {}
  ) {
    const params = new URLSearchParams();
    if (opts.schema) params.set('schema', opts.schema);
    if (opts.page) params.set('page', String(opts.page));
    if (opts.page_size) params.set('page_size', String(opts.page_size));
    if (opts.search) params.set('search', opts.search);
    if (opts.sort_by) params.set('sort_by', opts.sort_by);
    if (opts.sort_dir) params.set('sort_dir', opts.sort_dir);
    if (opts.filter_field) params.set('filter_field', opts.filter_field);
    if (opts.filter_value) params.set('filter_value', opts.filter_value);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiClient.get<RecordListResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/databases/${encodeURIComponent(
        dbName
      )}/objects/${encodeURIComponent(objectName)}/records${qs}`
    );
  },

  getRecordDetail(
    connectionId: string,
    dbName: string,
    objectName: string,
    recordId: string,
    schema?: string,
    pkColumn?: string
  ) {
    const params = new URLSearchParams();
    if (schema) params.set('schema', schema);
    if (pkColumn) params.set('pk_column', pkColumn);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiClient.get<RecordDetailResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/databases/${encodeURIComponent(
        dbName
      )}/objects/${encodeURIComponent(objectName)}/records/${encodeURIComponent(recordId)}${qs}`
    );
  },

  getChanges(connectionId: string, databaseName?: string, limit = 50) {
    const params = new URLSearchParams();
    if (databaseName) params.set('database_name', databaseName);
    params.set('limit', String(limit));
    return apiClient.get<ChangeMonitoringResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/changes?${params.toString()}`
    );
  },

  captureSnapshot(connectionId: string, databaseName?: string) {
    const qs = databaseName ? `?database_name=${encodeURIComponent(databaseName)}` : '';
    return apiClient.post<ChangeMonitoringResponse>(
      `/explorer/${encodeURIComponent(connectionId)}/changes/snapshot${qs}`,
      {}
    );
  },
};
