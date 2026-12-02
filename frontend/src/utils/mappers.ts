import { DatabaseEngine, DatabaseInstance, NodeHealth, ServerNode } from '@/types';

export function mapEngineLabel(engine?: string | null): DatabaseEngine {
  const normalized = String(engine || '').toLowerCase().replace(/[\s_-]+/g, '');
  if (normalized.includes('postgres')) return 'PostgreSQL';
  if (normalized.includes('mariadb')) return 'MariaDB';
  if (normalized.includes('mysql')) return 'MySQL';
  if (normalized.includes('mongo')) return 'MongoDB';
  if (normalized.includes('sqlserver') || normalized.includes('mssql')) return 'SQL Server';
  return 'PostgreSQL';
}

export function normalizeHealth(health?: string | null, fallback: NodeHealth = 'pending'): NodeHealth {
  const val = String(health || '').toLowerCase();
  if (val === 'healthy' || val === 'warning' || val === 'critical' || val === 'offline' || val === 'pending') {
    return val;
  }
  return fallback;
}

export function normalizeAgentStatus(status?: string | null): ServerNode['agentStatus'] {
  const val = String(status || '').toLowerCase();
  if (val === 'connected' || val === 'online') return 'connected';
  if (val === 'disconnected') return 'disconnected';
  if (val === 'syncing') return 'syncing';
  return 'pending';
}

export function formatTimestampLabel(value?: string | number | null, fallback = 'Pending'): string {
  if (!value) return fallback;
  if (typeof value === 'string' && !/^\d{4}-\d{2}-\d{2}/.test(value) && Number.isNaN(Number(value))) {
    return value;
  }
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toLocaleString();
}

export function mapServerResponse(raw: any): ServerNode {
  const agentStatus = normalizeAgentStatus(raw?.agent_status ?? raw?.agentStatus);
  return {
    id: String(raw?.id || raw?._id || ''),
    displayName: raw?.display_name ?? raw?.displayName ?? null,
    hostname: String(raw?.hostname || ''),
    ipAddress: String(raw?.ip_address || raw?.ipAddress || ''),
    os: String(raw?.os || [raw?.os_type, raw?.os_version].filter(Boolean).join(' ') || 'Linux'),
    osType: raw?.os_type ?? null,
    osVersion: raw?.os_version ?? null,
    region: String(raw?.region || raw?.environment || 'Unspecified'),
    environment: String(raw?.environment || 'Production'),
    agentStatus,
    collectorConnected: Boolean(raw?.collector_connected ?? agentStatus === 'connected'),
    isStale: Boolean(raw?.is_stale),
    statusMessage: raw?.status_message ?? null,
    agentVersion: raw?.agent_version ?? raw?.agentVersion ?? null,
    lastHeartbeat:
      raw?.last_heartbeat
        ? formatTimestampLabel(raw.last_heartbeat, 'Never')
        : raw?.lastHeartbeat && raw.lastHeartbeat !== 'Never'
        ? String(raw.lastHeartbeat)
        : null,
    cpuCores: raw?.cpu_cores ?? raw?.cpuCores ?? null,
    totalMemoryGb: raw?.ram_total_gb ?? raw?.total_memory_gb ?? raw?.totalMemoryGb ?? null,
    diskTotalGb: raw?.disk_total_gb ?? null,
    diskUsedGb: raw?.disk_used_gb ?? null,
    databaseCount: Number(raw?.database_count ?? raw?.databaseCount ?? 0),
    health: normalizeHealth(raw?.health, agentStatus === 'connected' ? 'healthy' : 'pending'),
    cpuUsagePercent: raw?.cpu_usage_percent ?? raw?.cpuUsagePercent ?? null,
    ramUsagePercent: raw?.ram_usage_percent ?? raw?.ramUsagePercent ?? null,
    diskUsagePercent: raw?.disk_usage_percent ?? raw?.diskUsagePercent ?? null,
    description: raw?.description ?? null,
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
    accessMethod: raw?.access_method ?? 'agent',
  };
}

export function mapDatabaseResponse(raw: any): DatabaseInstance {
  const monitoringStatus = String(raw?.monitoring_status || raw?.status || 'PENDING').toUpperCase();
  return {
    id: String(raw?.id || raw?._id || ''),
    name: String(raw?.name || raw?.display_name || raw?.database_name || ''),
    displayName: raw?.display_name ?? null,
    engine: mapEngineLabel(raw?.engine),
    version: String(raw?.version || '—'),
    host: raw?.host ?? undefined,
    port: raw?.port ?? undefined,
    databaseName: raw?.database_name ?? undefined,
    username: raw?.username ?? undefined,
    serverHostname: raw?.server_hostname ?? raw?.serverHostname ?? raw?.host ?? null,
    serverId: raw?.server_id ?? raw?.serverId ?? null,
    environment: String(raw?.environment || 'Production'),
    monitoringStatus,
    statusMessage: raw?.status_message ?? null,
    isStale: Boolean(raw?.is_stale),
    health: normalizeHealth(raw?.health, monitoringStatus === 'ACTIVE' ? 'healthy' : 'pending'),
    sizeGb: raw?.size_gb ?? raw?.sizeGb ?? null,
    activeConnections: raw?.active_connections ?? raw?.activeConnections ?? null,
    maxConnections: raw?.max_connections ?? raw?.maxConnections ?? null,
    bufferHitRatio: raw?.buffer_hit_ratio ?? raw?.bufferHitRatio ?? null,
    replicationLagMs: raw?.replication_lag_ms ?? raw?.replicationLagMs ?? null,
    qps: raw?.qps ?? null,
    p95LatencyMs: raw?.p95_latency_ms ?? null,
    collectionIntervalSeconds: raw?.collection_interval_seconds ?? 15,
    lastMonitored:
      raw?.last_collected_at
        ? formatTimestampLabel(raw.last_collected_at, 'Pending')
        : raw?.lastMonitored && raw.lastMonitored !== 'Pending'
        ? String(raw.lastMonitored)
        : null,
    description: raw?.description ?? null,
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
  };
}

