// Core TypeScript definitions for DBSentinel

export type Environment = 'Production (US-East)' | 'Staging (EU-Central)' | 'DR-Cluster (AP-South)';

export type DatabaseEngine = 'PostgreSQL' | 'MySQL' | 'MariaDB' | 'MongoDB' | 'SQL Server';

export type NodeHealth = 'healthy' | 'warning' | 'critical' | 'offline';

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
  hostname: string;
  ipAddress: string;
  os: string;
  region: string;
  environment: string;
  agentStatus: 'connected' | 'disconnected' | 'syncing' | 'pending';
  agentVersion: string;
  lastHeartbeat: string;
  cpuCores: number;
  totalMemoryGb: number;
  databaseCount: number;
  health: NodeHealth;
  cpuUsagePercent: number;
  ramUsagePercent: number;
  diskUsagePercent: number;
}

export interface DatabaseInstance {
  id: string;
  name: string;
  engine: DatabaseEngine;
  version: string;
  serverHostname: string;
  serverId: string;
  environment: string;
  health: NodeHealth;
  sizeGb: number;
  activeConnections: number;
  maxConnections: number;
  bufferHitRatio: number;
  replicationLagMs: number;
  lastMonitored: string;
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
