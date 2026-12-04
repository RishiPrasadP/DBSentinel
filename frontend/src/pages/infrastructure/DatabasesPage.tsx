import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { mapDatabaseResponse } from '@/utils/mappers';
import { DatabaseInstance } from '@/types';
import { useToast } from '@/context/ToastContext';
import { AddDatabaseWizard } from '@/components/wizards/AddDatabaseWizard';
import {
  FormSelect,
  FormField,
  ModalLayout,
  ModalHeader,
  ModalFooter,
  ConfirmationDialog,
} from '@/components/ui';
import {
  EmptyStateCard,
  ErrorStateBanner,
  SkeletonCardGrid,
} from '@/components/ui/EmptyStateCard';

export const DatabasesPage: React.FC = () => {
  const { addToast } = useToast();
  const [databases, setDatabases] = useState<DatabaseInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDbId, setSelectedDbId] = useState<string>('');
  const [engineFilter, setEngineFilter] = useState('All');
  const [envFilter, setEnvFilter] = useState('All');
  const [healthFilter, setHealthFilter] = useState('All');
  const [activeTab, setActiveTab] = useState<
    'overview' | 'performance' | 'schema' | 'users' | 'activity' | 'security' | 'settings'
  >('overview');

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editName, setEditName] = useState('');
  const [editMaxConns, setEditMaxConns] = useState('500');

  const loadDatabases = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<any[]>('/databases');
      const mapped = (Array.isArray(res?.data) ? res.data : []).map(mapDatabaseResponse);
      setDatabases(mapped);
      setSelectedDbId((prev) =>
        prev && mapped.some((d) => d.id === prev) ? prev : mapped[0]?.id || ''
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load databases.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDatabases(true);
  }, [loadDatabases]);

  const filtered = databases.filter((db) => {
    if (engineFilter !== 'All' && !db.engine.toLowerCase().includes(engineFilter.toLowerCase())) {
      return false;
    }
    if (envFilter !== 'All' && !db.environment.toLowerCase().includes(envFilter.toLowerCase())) {
      return false;
    }
    if (healthFilter !== 'All' && db.health.toLowerCase() !== healthFilter.toLowerCase()) {
      return false;
    }
    return true;
  });

  const selectedDb =
    databases.find((d) => d.id === selectedDbId) || filtered[0] || databases[0];

  const openEditModal = () => {
    if (!selectedDb) return;
    setEditName(selectedDb.name);
    setEditMaxConns(String(selectedDb.maxConnections || 500));
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDb || !editName.trim()) return;
    try {
      const updated = await apiClient.put<any>(`/databases/${selectedDb.id}`, {
        name: editName.trim(),
        display_name: editName.trim(),
        max_connections: Number(editMaxConns) || selectedDb.maxConnections || undefined,
      });
      const mapped = mapDatabaseResponse(updated.data);
      setDatabases((prev) => prev.map((d) => (d.id === selectedDb.id ? mapped : d)));
      setShowEditModal(false);
      addToast('Database Updated', `Updated settings for ${mapped.name}.`, 'success');
    } catch (err) {
      addToast('Update Failed', err instanceof ApiError ? err.detail : 'Failed to update database.', 'error');
    }
  };

  const handleDeleteDb = async () => {
    if (!selectedDb) return;
    const removedName = selectedDb.name;
    const targetId = selectedDb.id;
    try {
      await apiClient.delete(`/databases/${targetId}`);
      const remaining = databases.filter((d) => d.id !== targetId);
      setDatabases(remaining);
      setSelectedDbId(remaining[0]?.id || '');
      setShowDeleteConfirm(false);
      addToast('Database Removed', `${removedName} removed from monitoring.`, 'info');
    } catch (err) {
      setShowDeleteConfirm(false);
      addToast('Delete Failed', err instanceof ApiError ? err.detail : 'Failed to delete database.', 'error');
    }
  };

  const healthyCount = databases.filter((d) => d.health === 'healthy').length;
  const criticalCount = databases.filter((d) => d.health === 'critical').length;
  const activeConnsTotal = databases.reduce((acc, d) => acc + (d.activeConnections || 0), 0);
  const monitoredWithData = databases.filter((d) => d.activeConnections !== null);

  return (
    <div className="space-y-6">
      {/* Top Command & Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] text-blue-600 dark:text-blue-400 font-semibold uppercase tracking-wider mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            <span>Infrastructure Fleet</span>
            <span className="text-theme-border">•</span>
            <span className="text-theme-muted font-medium">
              {databases.length} Databases Monitored
            </span>
          </div>
          <h1 className="text-2xl lg:text-3xl text-theme-text font-bold tracking-tight">
            Databases
          </h1>
          <p className="text-xs text-theme-muted mt-0.5">
            Centralized inventory, health inspection, engine telemetry, and multi-tenant database administration.
          </p>
        </div>

        {/* Filter Controls & Register Button */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <FormSelect
              compact
              ariaLabel="Engine Filter"
              value={engineFilter}
              onChange={setEngineFilter}
              options={[
                { value: 'All', label: 'All Engines' },
                { value: 'PostgreSQL', label: 'PostgreSQL' },
                { value: 'MySQL', label: 'MySQL / Percona' },
                { value: 'MariaDB', label: 'MariaDB' },
                { value: 'MongoDB', label: 'MongoDB' },
                { value: 'SQL Server', label: 'MS SQL Server' },
              ]}
            />
          </div>

          <div className="w-40">
            <FormSelect
              compact
              ariaLabel="Environment Filter"
              value={envFilter}
              onChange={setEnvFilter}
              options={[
                { value: 'All', label: 'All Environments' },
                { value: 'Production', label: 'Production' },
                { value: 'Staging', label: 'Staging' },
                { value: 'DR', label: 'DR-Cluster' },
              ]}
            />
          </div>

          <div className="w-36">
            <FormSelect
              compact
              ariaLabel="Health Filter"
              value={healthFilter}
              onChange={setHealthFilter}
              options={[
                { value: 'All', label: 'All Statuses' },
                { value: 'healthy', label: 'Healthy' },
                { value: 'warning', label: 'Degraded / Lag' },
                { value: 'critical', label: 'Critical' },
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">add_circle</span>
            <span>Register Database</span>
          </button>
        </div>
      </div>

      {error && <ErrorStateBanner message={error} onRetry={() => void loadDatabases(true)} />}
      {loading && <SkeletonCardGrid count={4} />}

      {/* KPI Metric Bento (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-theme-card border border-theme-border shadow-card flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-theme-muted font-semibold">Total Databases</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-blue-500">
              <span className="material-symbols-outlined text-[18px]">database</span>
            </div>
          </div>
          <div>
            <span className="text-2xl text-theme-text font-bold leading-none tabular-nums">
              {databases.length}
            </span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-theme-border text-[11px] text-theme-muted">
              <span>Multi-engine fleet</span>
              <span className="text-blue-600 dark:text-blue-400 font-semibold">Live Telemetry</span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-theme-card border border-theme-border shadow-card flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-theme-muted font-semibold">Healthy Clusters</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </div>
          </div>
          <div>
            <span className="text-2xl text-theme-text font-bold leading-none tabular-nums">
              {healthyCount}
            </span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-theme-border text-[11px]">
              <span className="text-theme-muted">Fleet SLA</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {databases.length ? ((healthyCount / databases.length) * 100).toFixed(1) : 0}% Optimal
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-theme-card border border-theme-border shadow-card flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-theme-muted font-semibold">Critical Incidents</span>
            <div className="w-8 h-8 rounded-lg bg-rose-500/12 border border-rose-500/25 flex items-center justify-center text-rose-500">
              <span className="material-symbols-outlined text-[18px]">error</span>
            </div>
          </div>
          <div>
            <span className="text-2xl text-rose-500 font-bold leading-none tabular-nums">
              {criticalCount}
            </span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-theme-border text-[11px]">
              <span className="text-theme-muted">Triage Priority</span>
              <span className="text-rose-500 font-semibold">
                {criticalCount > 0 ? 'Requires Attention' : 'Zero Critical'}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-theme-card border border-theme-border shadow-card flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-theme-muted font-semibold">Active Connections</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-blue-500">
              <span className="material-symbols-outlined text-[18px]">hub</span>
            </div>
          </div>
          <div>
            <span className="text-2xl text-theme-text font-bold leading-none tabular-nums">
              {monitoredWithData.length > 0 ? activeConnsTotal.toLocaleString() : '0'}
            </span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-theme-border text-[11px]">
              <span className="text-theme-muted">Telemetry Feed</span>
              <span className="text-blue-600 dark:text-blue-400 font-semibold">
                {monitoredWithData.length > 0
                  ? `${monitoredWithData.length} Streaming`
                  : 'Pending Collector'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Databases Inventory Table */}
      <div className="bg-theme-card border border-theme-border rounded-xl shadow-card overflow-hidden">
        <div className="p-4 border-b border-theme-border flex flex-wrap items-center justify-between gap-2 bg-theme-subtle/50">
          <div>
            <h2 className="text-sm font-bold text-theme-text">
              Monitored Databases ({filtered.length})
            </h2>
            <p className="text-[11px] text-theme-muted">
              Click any database to inspect live telemetry tabs below
            </p>
          </div>
          {selectedDb && (
            <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold">
              Active Selection: {selectedDb.name}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-theme-base text-theme-muted text-[11px] uppercase tracking-wider h-10 border-b border-theme-border">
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
            <tbody className="divide-y divide-theme-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-theme-muted text-xs">
                    Loading databases...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6">
                    <EmptyStateCard
                      compact
                      icon="database"
                      title={databases.length === 0 ? 'No Databases Registered' : 'No Matching Databases'}
                      description={
                        databases.length === 0
                          ? 'Register your first database instance to begin real-time monitoring and health tracking.'
                          : 'No databases match the active filters.'
                      }
                      primaryAction={
                        databases.length === 0
                          ? {
                              label: 'Register Database',
                              icon: 'add_circle',
                              onClick: () => setShowRegisterModal(true),
                            }
                          : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((db) => {
                  const isSelected = selectedDb?.id === db.id;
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
                      onClick={() => setSelectedDbId(db.id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-500/10' : 'hover:bg-theme-subtle/60'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              db.health === 'healthy'
                                ? 'bg-emerald-500'
                                : db.health === 'warning'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                          />
                          <div className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/25 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs flex-shrink-0">
                            {enginePill}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs text-theme-text font-bold truncate">
                              {db.name}
                            </span>
                            {isSelected && (
                              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                                Selected for Inspection
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col">
                          <span className="text-theme-text">{db.serverHostname}</span>
                          <span className="font-mono text-[10px] text-theme-muted">
                            {db.engine === 'MySQL' || db.engine === 'MariaDB'
                              ? '3306'
                              : db.engine === 'MongoDB'
                              ? '27017'
                              : db.engine === 'SQL Server'
                              ? '1433'
                              : '5432'}{' '}
                            (TCP)
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="px-2 py-0.5 rounded bg-theme-subtle border border-theme-border text-theme-text text-[11px] font-semibold">
                          {db.environment}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-theme-muted text-[11px]">
                        {db.version}
                      </td>
                      <td className="px-3 py-3">
                        {db.sizeGb !== null ? (
                          <div className="flex flex-col gap-1">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-theme-text font-medium">
                                {db.sizeGb} GB
                              </span>
                              <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                {((db.sizeGb / 5000) * 100).toFixed(1)}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-theme-subtle overflow-hidden">
                              <div
                                className="h-full bg-blue-500 rounded-full"
                                style={{ width: `${Math.min(100, (db.sizeGb / 5000) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-theme-muted font-mono">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        <span className="text-theme-text font-bold">
                          {db.activeConnections ?? '—'}
                        </span>
                        {db.maxConnections !== null && (
                          <span className="text-theme-muted text-[10px]">
                            {' '}
                            / {db.maxConnections}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-theme-muted tabular-nums text-[11px]">
                        {db.lastMonitored}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={db.health} size="sm" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Database Inspection Details Panel */}
      {selectedDb && (
        <div className="bg-theme-card border border-theme-border rounded-xl shadow-card overflow-hidden">
          <div className="p-4 lg:p-5 border-b border-theme-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-theme-subtle/50">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-theme-text">{selectedDb.name}</h2>
                <StatusBadge status={selectedDb.health} size="sm" />
              </div>
              <p className="text-xs text-theme-muted mt-0.5">
                Engine: <strong className="text-theme-text">{selectedDb.engine} {selectedDb.version}</strong> • Server:{' '}
                <strong className="text-theme-text">{selectedDb.serverHostname}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-theme-muted tabular-nums hidden md:inline mr-1">
                Buffer Cache Hit:{' '}
                <strong className="text-emerald-500">
                  {selectedDb.bufferHitRatio !== null ? `${selectedDb.bufferHitRatio}%` : '—'}
                </strong>
              </span>
              <button
                type="button"
                onClick={openEditModal}
                className="px-3 py-1.5 rounded-xl border border-theme-border hover:bg-theme-subtle text-theme-text font-semibold text-xs flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">tune</span>
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="px-3 py-1.5 rounded-xl border border-rose-500/30 hover:bg-rose-500/10 text-rose-500 font-semibold text-xs flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">delete</span>
                <span>Remove</span>
              </button>
              <Link
                to={`/explorer/${selectedDb.id}`}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors flex items-center gap-1 shadow-xs"
              >
                <span className="material-symbols-outlined text-[15px]">explore</span>
                <span>Explore</span>
              </Link>
              <Link
                to={`/databases/${selectedDb.id}`}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors flex items-center gap-1 shadow-xs"
              >
                <span>Full Analytics</span>
                <span className="material-symbols-outlined text-[15px]">open_in_new</span>
              </Link>
            </div>
          </div>

          {/* 7 Deep-Dive Tabs */}
          <div className="flex border-b border-theme-border bg-theme-base px-4 overflow-x-auto text-xs">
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
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`py-3 px-4 font-semibold whitespace-nowrap transition-colors border-b-2 ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600 dark:text-blue-400 font-bold'
                    : 'border-transparent text-theme-muted hover:text-theme-text'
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
                <div className="p-4 bg-theme-base border border-theme-border rounded-xl">
                  <span className="text-theme-muted block mb-1 font-semibold">
                    Active Client Connections
                  </span>
                  <span className="text-2xl font-bold text-theme-text tabular-nums">
                    {selectedDb.activeConnections ?? '—'}
                  </span>
                  <span className="text-theme-muted text-[11px] block mt-1">
                    {selectedDb.activeConnections !== null && selectedDb.maxConnections
                      ? `Out of ${selectedDb.maxConnections} allowed pool slots (${((selectedDb.activeConnections / selectedDb.maxConnections) * 100).toFixed(0)}%)`
                      : selectedDb.statusMessage || 'Monitoring pending collector connection'}
                  </span>
                </div>
                <div className="p-4 bg-theme-base border border-theme-border rounded-xl">
                  <span className="text-theme-muted block mb-1 font-semibold">
                    Buffer Cache Hit Ratio
                  </span>
                  <span className="text-2xl font-bold text-emerald-500 tabular-nums">
                    {selectedDb.bufferHitRatio !== null ? `${selectedDb.bufferHitRatio}%` : '—'}
                  </span>
                  <span className="text-theme-muted text-[11px] block mt-1 font-semibold">
                    {selectedDb.bufferHitRatio !== null
                      ? selectedDb.bufferHitRatio >= 95
                        ? 'Optimal cache efficiency'
                        : 'Below 95% target'
                      : 'Awaiting telemetry samples'}
                  </span>
                </div>
                <div className="p-4 bg-theme-base border border-theme-border rounded-xl">
                  <span className="text-theme-muted block mb-1 font-semibold">Replication Lag</span>
                  <span
                    className={`text-2xl font-bold tabular-nums ${
                      (selectedDb.replicationLagMs ?? 0) > 2000 ? 'text-rose-500' : 'text-theme-text'
                    }`}
                  >
                    {selectedDb.replicationLagMs !== null
                      ? `${selectedDb.replicationLagMs.toLocaleString()} ms`
                      : '—'}
                  </span>
                  <span className="text-theme-muted text-[11px] block mt-1">
                    {selectedDb.replicationLagMs === null
                      ? 'Pending telemetry feed'
                      : selectedDb.replicationLagMs > 2000
                      ? 'Exceeding 2.0s SLA limit'
                      : 'Within replication threshold'}
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'performance' && (
              <EmptyStateCard
                compact
                icon="speed"
                title="No Real-Time Latency Samples"
                description={`Connect telemetry metrics ingestion for ${selectedDb.name} to inspect live QPS, latency percentiles, and lock statistics.`}
              />
            )}

            {activeTab === 'schema' && (
              <EmptyStateCard
                compact
                icon="schema"
                title="No Schema Metadata Collected"
                description={`Schema catalog inspection for ${selectedDb.name} will appear after connecting a live database collector.`}
              />
            )}

            {activeTab === 'users' && (
              <EmptyStateCard
                compact
                icon="group"
                title="No Database Accounts Discovered"
                description={`Inspect or manage internal users from the Full Analytics console once live inspection runs on ${selectedDb.name}.`}
              />
            )}

            {activeTab === 'activity' && (
              <EmptyStateCard
                compact
                icon="history"
                title="No Slow Queries Recorded"
                description={`No query traces or transaction spikes have been recorded for ${selectedDb.name}.`}
              />
            )}

            {activeTab === 'security' && (
              <EmptyStateCard
                compact
                icon="verified_user"
                title="Security Audit Pending"
                description={`${selectedDb.name} (${selectedDb.engine}) awaits security inspection telemetry.`}
              />
            )}

            {activeTab === 'settings' && (
              <div className="p-4 bg-theme-base border border-theme-border rounded-xl text-theme-muted space-y-1.5">
                <p>
                  <strong className="text-theme-text">Status:</strong>{' '}
                  {selectedDb.statusMessage || selectedDb.lastMonitored}
                </p>
                <p>
                  <strong className="text-theme-text">Environment:</strong> {selectedDb.environment} •{' '}
                  <strong className="text-theme-text">Host:</strong> {selectedDb.serverHostname}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Multi-Step Add Database Wizard */}
      <AddDatabaseWizard
        isOpen={showRegisterModal}
        onClose={() => setShowRegisterModal(false)}
        onSuccess={(newDb) => {
          setDatabases((prev) => [newDb, ...prev]);
          setSelectedDbId(newDb.id);
        }}
      />

      {/* Edit Database Modal */}
      <ModalLayout
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        maxWidthClass="max-w-md"
        ariaLabel="Edit Database Configuration"
      >
        <ModalHeader
          title="Edit Database Configuration"
          subtitle={selectedDb?.name}
          icon="tune"
          onClose={() => setShowEditModal(false)}
        />

        <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            <FormField
              label="Display Alias"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
            <FormField
              label="Max Connection Pool Capacity"
              required
              type="number"
              mono
              value={editMaxConns}
              onChange={(e) => setEditMaxConns(e.target.value)}
            />
          </div>

          <ModalFooter
            rightContent={
              <>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-xs font-semibold text-theme-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Save Changes
                </button>
              </>
            }
          />
        </form>
      </ModalLayout>

      {/* Delete Database Confirmation */}
      <ConfirmationDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteDb}
        title="Remove Database Instance"
        subtitle="Destructive Action"
        variant="danger"
        confirmLabel="Remove Database"
        description={
          <span>
            Are you sure you want to stop monitoring{' '}
            <strong className="text-theme-text">{selectedDb?.name}</strong>? Historical metrics will be retained per your archiving policy.
          </span>
        }
      />
    </div>
  );
};
