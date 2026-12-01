// Core TypeScript definitions for DBSentinel

export type Environment = string;

export type DatabaseEngine = 'PostgreSQL' | 'MySQL' | 'MariaDB' | 'MongoDB' | 'SQL Server';

export type NodeHealth = 'healthy' | 'warning' | 'critical' | 'offline' | 'pending';

export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low';

export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'Super Admin' | 'Database Admin' | 'Security Analyst' | 'Monitoring Analyst' | 'Viewer';
  avatarUrl?: string;
  mfaEnabled: boolean;
  lastLogin: string;
}

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: string; // Material Symbol name
  badge?: number | string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export interface MetricCardData {
  title: string;
  value: string | number;
  subValue?: string;
  change?: string;
  trend?: 'up' | 'down' | 'neutral';
  status?: NodeHealth;
  icon: string;
}

export interface SlowQuery {
  id: string;
  digest: string;
  query: string;
  database: string;
  engine: DatabaseEngine;
  durationMs: number;
  rowsExamined: number;
  rowsSent: number;
  clientIp: string;
  lockWaitMs: number;
  status: 'running' | 'completed' | 'blocked';
  timestamp: string;
  cpuPercent: number;
}

export interface TelemetryPoint {
  time: string;
  userCpu: number;
  systemCpu: number;
  ramUsage: number;
  activeConnections: number;
  idleConnections: number;
  idleInTx: number;
  maxPool: number;
  qps: number;
  p95Latency: number;
  p99Latency: number;
  diskUsedGb: number;
  diskTotalGb: number;
  iops: number;
  networkInMbps: number;
  networkOutMbps: number;
}

export interface ServerNode {
  id: string;
  displayName?: string | null;
  hostname: string;
  ipAddress: string;
  os: string;
  osType?: string | null;
  osVersion?: string | null;
  region: string;
  environment: string;
  agentStatus: 'connected' | 'disconnected' | 'syncing' | 'pending' | 'CONNECTED' | 'DISCONNECTED' | 'PENDING';
  collectorConnected?: boolean;
  isStale?: boolean;
  statusMessage?: string | null;
  agentVersion: string | null;
  lastHeartbeat: string | null;
  cpuCores: number | null;
  totalMemoryGb: number | null;
  diskTotalGb?: number | null;
  diskUsedGb?: number | null;
  databaseCount: number;
  health: NodeHealth;
  cpuUsagePercent: number | null;
  ramUsagePercent: number | null;
  diskUsagePercent: number | null;
  description?: string | null;
  tags?: string[];
  accessMethod?: string;
}

export interface DatabaseInstance {
  id: string;
  name: string;
  displayName?: string | null;
  engine: DatabaseEngine;
  version: string;
  host?: string;
  port?: number;
  databaseName?: string;
  username?: string;
  serverHostname: string | null;
  serverId: string | null;
  environment: string;
  monitoringStatus?: string;
  statusMessage?: string | null;
  isStale?: boolean;
  health: NodeHealth;
  sizeGb: number | null;
  activeConnections: number | null;
  maxConnections: number | null;
  bufferHitRatio: number | null;
  replicationLagMs: number | null;
  qps?: number | null;
  p95LatencyMs?: number | null;
  collectionIntervalSeconds?: number;
  lastMonitored: string | null;
  description?: string | null;
  tags?: string[];
}

export interface AlertItem {
  id: string;
  title: string;
  description: string;
  severity: AlertSeverity;
  status: AlertStatus;
  server: string;
  database?: string;
  engine?: DatabaseEngine;
  eventType: string;
  timestamp: string;
  assignedTo?: string;
  recommendedAction?: string;
}

export interface DatabaseUser {
  id: string;
  database: string;
  engine: DatabaseEngine;
  username: string;
  roles: string[];
  privileges: string[];
  authType: 'SCRAM-SHA-256' | 'caching_sha2_password' | 'Certificate' | 'Windows Auth';
  status: 'active' | 'locked' | 'suspended';
  lastLogin: string;
}

export interface SchemaChangeEvent {
  id: string;
  timestamp: string;
  database: string;
  engine: DatabaseEngine;
  changeType: 'CREATE TABLE' | 'ALTER TABLE' | 'DROP TABLE' | 'CREATE INDEX' | 'ADD COLUMN';
  objectName: string;
  actor: string;
  clientIp: string;
  ddlBefore: string;
  ddlAfter: string;
  riskLevel: 'low' | 'medium' | 'high';
}
