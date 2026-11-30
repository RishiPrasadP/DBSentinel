import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { mockDatabases } from '@/services/mock/mockData';
import { DatabaseInstance } from '@/types';
import { useToast } from '@/context/ToastContext';
import { AddDatabaseWizard } from '@/components/wizards/AddDatabaseWizard';

export const DatabasesPage: React.FC = () => {
  const { addToast } = useToast();
  const [databases, setDatabases] = useState<DatabaseInstance[]>(mockDatabases);
  const [selectedDb, setSelectedDb] = useState<DatabaseInstance>(mockDatabases[0]);
  const [engineFilter, setEngineFilter] = useState('All');
  const [envFilter, setEnvFilter] = useState('All');
  const [healthFilter, setHealthFilter] = useState('All');
  const [activeTab, setActiveTab] = useState<
    'overview' | 'performance' | 'schema' | 'users' | 'activity' | 'security' | 'settings'
  >('overview');

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [newDbName, setNewDbName] = useState('');
  const [newEngine, setNewEngine] = useState<'PostgreSQL' | 'MySQL' | 'MongoDB' | 'SQL Server'>('PostgreSQL');
  const [newHost, setNewHost] = useState('prod-aurora-primary-01');

  const filtered = databases.filter((db) => {
    if (engineFilter !== 'All' && !db.engine.toLowerCase().includes(engineFilter.toLowerCase())) return false;
    if (envFilter !== 'All' && !db.environment.toLowerCase().includes(envFilter.toLowerCase())) return false;
    if (healthFilter !== 'All' && db.health.toLowerCase() !== healthFilter.toLowerCase()) return false;
    return true;
  });

  const handleRegisterDb = (e: React.FormEvent) => {
    e.preventDefault();
    const created: DatabaseInstance = {
      id: `db-${Date.now().toString().slice(-4)}`,
      name: newDbName || `tenant_analytics_db_${databases.length + 1}`,
      engine: newEngine,
      version: newEngine === 'PostgreSQL' ? '16.2 Enterprise' : '8.4 Enterprise',
      serverHostname: newHost,
      serverId: 'srv-01',
      environment: 'Production (US-East)',
      health: 'healthy',
      sizeGb: 320.0,
      activeConnections: 45,
      maxConnections: 500,
      bufferHitRatio: 99.2,
      replicationLagMs: 12,
      lastMonitored: 'Just now',
    };
    setDatabases([created, ...databases]);
    setSelectedDb(created);
    setShowRegisterModal(false);
    setNewDbName('');
    addToast('Database Registered', `Instance ${created.name} onboarded into monitoring telemetry.`, 'success');
  };

  return (
    <div className="space-y-6">
      {/* Top Command & Action Bar matching Stitch design */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 font-label-xs text-[11px] text-secondary font-semibold uppercase tracking-wider mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
            <span>Infrastructure Fleet</span>
            <span className="text-outline-variant">•</span>
            <span className="text-on-surface-variant font-medium">184 Databases Monitored</span>
          </div>
          <h1 className="font-headline-xl text-2xl lg:text-3xl text-primary font-bold tracking-tight">
            Databases
          </h1>
          <p className="font-body-md text-xs text-on-surface-variant mt-0.5">
            Centralized inventory, health inspection, engine telemetry, and multi-tenant database administration.
          </p>
        </div>

        {/* Filter Controls & Register Button */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Engine Filter */}
          <div className="relative">
            <select
              aria-label="Engine Filter"
              value={engineFilter}
              onChange={(e) => setEngineFilter(e.target.value)}
              className="h-9 pl-3 pr-8 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface font-title-sm text-xs shadow-xs focus:outline-none cursor-pointer appearance-none"
            >
              <option value="All">All Engines</option>
              <option value="PostgreSQL">PostgreSQL</option>
              <option value="MySQL">MySQL / Percona</option>
              <option value="MongoDB">MongoDB</option>
              <option value="SQL Server">MS SQL Server</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2 top-2 text-[16px]">
              expand_more
            </span>
          </div>

          {/* Environment Filter */}
          <div className="relative">
            <select
              aria-label="Environment Filter"
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              className="h-9 pl-3 pr-8 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface font-title-sm text-xs shadow-xs focus:outline-none cursor-pointer appearance-none"
            >
              <option value="All">All Environments</option>
              <option value="Production">Production</option>
              <option value="Staging">Staging</option>
              <option value="DR">DR-Cluster</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2 top-2 text-[16px]">
              expand_more
            </span>
          </div>

          {/* Health Filter */}
          <div className="relative">
            <select
              aria-label="Health Filter"
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value)}
              className="h-9 pl-3 pr-8 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface font-title-sm text-xs shadow-xs focus:outline-none cursor-pointer appearance-none"
            >
              <option value="All">All Statuses</option>
              <option value="healthy">Healthy</option>
              <option value="warning">Degraded / Lag</option>
              <option value="critical">Critical</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2 top-2 text-[16px]">
              expand_more
            </span>
          </div>

          {/* Primary Action Button */}
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="h-9 px-4 rounded-lg bg-secondary text-on-secondary font-title-sm text-xs font-semibold flex items-center gap-1.5 shadow-xs hover:bg-secondary-container transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Register Database</span>
          </button>
        </div>
      </div>

      {/* KPI Metric Bento (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Total Databases</span>
            <div className="w-8 h-8 rounded-lg bg-surface-container-low flex items-center justify-center text-secondary">
              <span className="material-symbols-outlined text-[18px]">database</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">184</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px] text-outline">
              <span>Across 4 engines</span>
              <span className="text-secondary font-semibold">54% PostgreSQL</span>
            </div>
          </div>
        </div>

        {/* Card 2 */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Healthy Clusters</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-healthy">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">178</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
              <span className="text-outline">Fleet SLA</span>
              <span className="text-healthy font-semibold">96.7% Optimal</span>
            </div>
          </div>
        </div>

        {/* Card 3 */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Critical Incidents</span>
            <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center text-error">
              <span className="material-symbols-outlined text-[18px]">error</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-error font-bold leading-none">2</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
              <span className="text-outline">Active Lag</span>
              <span className="text-error font-semibold">global_inventory_catalog</span>
            </div>
          </div>
        </div>

        {/* Card 4 */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Fleet Queries / Sec</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-secondary">
              <span className="material-symbols-outlined text-[18px]">speed</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-primary font-bold leading-none">14,290</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
              <span className="text-outline">Buffer Hit</span>
              <span className="text-secondary font-semibold">99.4% Memory Served</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Databases Inventory Table */}
      <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-low/40">
          <div>
            <h2 className="font-headline-md text-sm font-bold text-on-surface">
              Monitored Databases ({filtered.length})
            </h2>
            <p className="font-body-sm text-[11px] text-on-surface-variant">
              Click any database to inspect live tabs below
            </p>
          </div>
          <span className="text-xs text-secondary font-semibold">
            Active Selection: {selectedDb.name}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-outline font-label-xs text-[11px] uppercase tracking-wider h-10 border-b border-outline-variant/30">
                <th className="px-4 font-semibold">Database Name</th>
                <th className="px-3 font-semibold">Host Server</th>
                <th className="px-3 font-semibold">Environment</th>
                <th className="px-3 font-semibold">Engine Version</th>
                <th className="px-3 font-semibold w-48">Storage &amp; Usage</th>
                <th className="px-3 font-semibold text-right">Active Conns</th>
                <th className="px-3 font-semibold">Monitored</th>
                <th className="px-4 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filtered.map((db) => {
                const isSelected = selectedDb.id === db.id;
                const enginePill =
                  db.engine === 'PostgreSQL'
                    ? 'PG'
                    : db.engine === 'MySQL'
                    ? 'MY'
                    : db.engine === 'MongoDB'
                    ? 'MG'
                    : 'MS';

                return (
                  <tr
                    key={db.id}
                    onClick={() => setSelectedDb(db)}
                    className={`transition-colors cursor-pointer ${
                      isSelected ? 'bg-surface-container-low/80 font-semibold' : 'hover:bg-surface-container-low/40'
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            db.health === 'healthy'
                              ? 'bg-secondary'
                              : db.health === 'warning'
                              ? 'bg-warning'
                              : 'bg-error'
                          }`}
                        />
                        <div className="w-7 h-7 rounded bg-secondary-fixed text-primary flex items-center justify-center font-bold text-xs">
                          {enginePill}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="font-title-sm text-xs text-primary font-bold truncate">
                            {db.name}
                          </span>
                          {isSelected && (
                            <span className="font-label-xs text-[10px] text-secondary font-medium">
                              Selected for Inspection
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col">
                        <span className="text-on-surface">{db.serverHostname}</span>
                        <span className="font-code-inline text-[10px] text-outline">
                          5432 (TCP)
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className="px-2 py-0.5 rounded bg-surface-container text-primary font-label-xs text-[11px] font-semibold">
                        {db.environment}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-code-inline text-on-surface text-[11px]">
                      {db.version}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between font-label-xs text-[10px]">
                          <span className="text-on-surface font-medium">
                            {db.sizeGb} GB <span className="text-outline">/ 5 TB</span>
                          </span>
                          <span className="text-secondary font-semibold">
                            {((db.sizeGb / 5000) * 100).toFixed(0)}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
                          <div
                            className="h-full bg-secondary rounded-full"
                            style={{ width: `${Math.min(100, (db.sizeGb / 5000) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <span className="font-code-inline text-on-surface font-bold">
                        {db.activeConnections}
                      </span>
                      <span className="font-code-inline text-outline text-[10px]">
                        {' '}/ {db.maxConnections}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-outline tabular-nums text-[11px]">
                      {db.lastMonitored}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <StatusBadge status={db.health} size="sm" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Database Inspection Details Panel with 7 Full Tabs */}
      <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-md overflow-hidden">
        {/* Inspection Header */}
        <div className="p-4 lg:p-5 border-b border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-low/40">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-headline-md text-base font-bold text-on-surface">
                {selectedDb.name}
              </h2>
              <StatusBadge status={selectedDb.health} size="sm" />
            </div>
            <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
              Engine: <strong>{selectedDb.engine} {selectedDb.version}</strong> • Server: <strong>{selectedDb.serverHostname}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-label-xs text-xs text-outline tabular-nums hidden sm:inline">
              Buffer Cache Hit: <strong className="text-healthy">{selectedDb.bufferHitRatio}%</strong>
            </span>
            <Link
              to={`/databases/${selectedDb.id}`}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors flex items-center gap-1 shadow-xs"
            >
              <span>Full Analytics</span>
              <span className="material-symbols-outlined text-[15px]">open_in_new</span>
            </Link>
          </div>
        </div>

        {/* 7 Deep-Dive Tabs from Phase 5 Requirements */}
        <div className="flex border-b border-outline-variant/30 bg-surface-container-low px-4 overflow-x-auto text-xs">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'performance', label: 'Performance & Latency' },
            { id: 'schema', label: 'Schema & Tables' },
            { id: 'users', label: 'Users & Grants' },
            { id: 'activity', label: 'Slow Queries & Activity' },
            { id: 'security', label: 'Security & Posture' },
            { id: 'settings', label: 'Settings & Backups' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`py-3 px-4 font-semibold whitespace-nowrap transition-colors border-b-2 ${
                activeTab === tab.id
                  ? 'border-secondary text-secondary font-bold'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="p-6 text-xs">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-surface-container-low rounded-xl">
                <span className="font-label-md text-outline block mb-1">Active Client Connections</span>
                <span className="font-metric-display text-2xl font-bold text-primary">
                  {selectedDb.activeConnections}
                </span>
                <span className="text-outline text-[11px] block mt-1">
                  Out of {selectedDb.maxConnections} allowed pool slots ({((selectedDb.activeConnections / selectedDb.maxConnections) * 100).toFixed(0)}%)
                </span>
              </div>
              <div className="p-4 bg-surface-container-low rounded-xl">
                <span className="font-label-md text-outline block mb-1">Buffer Cache Hit Ratio</span>
                <span className="font-metric-display text-2xl font-bold text-healthy">
                  {selectedDb.bufferHitRatio}%
                </span>
                <span className="text-healthy text-[11px] block mt-1 font-semibold">
                  Optimal (Target &gt; 99.0%)
                </span>
              </div>
              <div className="p-4 bg-surface-container-low rounded-xl">
                <span className="font-label-md text-outline block mb-1">Replication Lag</span>
                <span className={`font-metric-display text-2xl font-bold ${selectedDb.replicationLagMs > 2000 ? 'text-error' : 'text-primary'}`}>
                  {selectedDb.replicationLagMs.toLocaleString()} ms
                </span>
                <span className="text-outline text-[11px] block mt-1">
                  {selectedDb.replicationLagMs > 2000 ? 'Exceeding 2.0s SLA limit' : 'Synchronized with primary node'}
                </span>
              </div>
            </div>
          )}

          {activeTab === 'performance' && (
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-on-surface">Execution Latency &amp; Lock Profiler</h3>
              <div className="p-4 bg-surface-container-low rounded-xl space-y-2 text-on-surface-variant">
                <p>
                  P95 transaction latency on <strong>{selectedDb.name}</strong> is currently 1.48ms. No deadlock graphs detected in transaction logs.
                </p>
                <div className="grid grid-cols-2 gap-4 mt-2 font-mono text-[11px]">
                  <div>Transactions / sec: <strong>1,840 TPS</strong></div>
                  <div>Cache Invalidation Rate: <strong>0.02%</strong></div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'schema' && (
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-on-surface">Database Objects &amp; Partition Health</h3>
              <div className="p-4 bg-surface-container-low rounded-xl text-on-surface-variant space-y-2">
                <p>
                  Containing 34 partitioned tables, 142 B-Tree indexes, and 4 materialized views.
                </p>
                <p className="text-[11px] text-outline">
                  Largest table: <code>orders_partition_2026</code> (480 GB, 42.1M tuples).
                </p>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-on-surface">Associated Internal Database Accounts</h3>
              <div className="p-4 bg-surface-container-low rounded-xl text-on-surface-variant space-y-2">
                <p>
                  4 database users mapped to this catalog: <code>billing_app_svc</code> (db_datareader, db_datawriter), <code>sentinel_monitor</code> (pg_monitor).
                </p>
                <p className="text-[11px] text-healthy font-semibold">
                  All accounts authenticate via SCRAM-SHA-256. Zero plaintext credentials.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-on-surface">Recent Transaction Spikes</h3>
              <div className="p-4 bg-surface-container-low rounded-xl text-on-surface-variant">
                <p>
                  Last query requiring &gt; 1,000ms was logged 14 minutes ago on query digest <code>0x8F9A2B3C</code>.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-on-surface">Encryption &amp; Vulnerability Posture</h3>
              <div className="p-4 bg-surface-container-low rounded-xl text-on-surface-variant space-y-2">
                <p>
                  Database is fully isolated inside private VPC subnet <code>10.142.18.0/24</code>. TLS 1.3 encryption is strictly enforced.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-on-surface">Telemetry &amp; Backup Configuration</h3>
              <div className="p-4 bg-surface-container-low rounded-xl text-on-surface-variant space-y-2">
                <p>
                  Automated WAL archiving enabled. Daily point-in-time recovery (PITR) snapshots retained for 35 days in encrypted S3 bucket.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Multi-Step Add Database Wizard */}
      <AddDatabaseWizard
        isOpen={showRegisterModal}
        onClose={() => setShowRegisterModal(false)}
        onSuccess={(newDb) => {
          setDatabases([newDb, ...databases]);
          setSelectedDb(newDb);
        }}
      />
    </div>
  );
};
