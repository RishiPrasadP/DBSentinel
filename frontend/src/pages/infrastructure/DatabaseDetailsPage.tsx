import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { apiClient, ApiError } from '@/services/api/apiClient';
import {
  mapDatabaseResponse,
  mapServerResponse,
  formatTimestampLabel,
} from '@/utils/mappers';
import { DatabaseInstance, ServerNode } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { MetricCard } from '@/components/common/MetricCard';
import {
  ModalLayout,
  ModalHeader,
  ModalFooter,
  ConfirmationDialog,
  FormField,
} from '@/components/ui';
import {
  EmptyStateCard,
  ErrorStateBanner,
  SkeletonCardGrid,
} from '@/components/ui/EmptyStateCard';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

export const DatabaseDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { colors } = useTheme();
  const { addToast } = useToast();

  const [db, setDb] = useState<DatabaseInstance | null>(null);
  const [associatedServer, setAssociatedServer] = useState<ServerNode | null>(null);
  const [timeseries, setTimeseries] = useState<any[]>([]);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [timeRange, setTimeRange] = useState<'15m' | '1h' | '6h' | '24h' | '7d'>('1h');
  const [activeTab, setActiveTab] = useState<'slow-queries' | 'locks' | 'tablespace' | 'events'>('slow-queries');
  const [isPaused, setIsPaused] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editMaxConnections, setEditMaxConnections] = useState(500);

  const loadDatabaseDetails = useCallback(async () => {
    if (!id) {
      setLoading(false);
      setError('Database identifier missing.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [dbRes, srvRes, tsRes, auditRes] = await Promise.all([
        apiClient.get<any>(`/databases/${encodeURIComponent(id)}`),
        apiClient.get<any[]>('/servers').catch(() => ({ data: [] })),
        apiClient
          .get<any>(
            `/metrics/timeseries?target_id=${encodeURIComponent(id)}&target_type=database&time_range=${encodeURIComponent(timeRange)}`
          )
          .catch(() => ({ data: { points: [] } })),
        apiClient.get<any[]>('/security/audit-logs').catch(() => ({ data: [] })),
      ]);

      const mappedDb = mapDatabaseResponse(dbRes.data);
      setDb(mappedDb);
      setEditDisplayName(mappedDb.name);
      setEditMaxConnections(mappedDb.maxConnections || 500);

      const srvs = (Array.isArray(srvRes?.data) ? srvRes.data : []).map(mapServerResponse);
      const matchedServer =
        srvs.find((s) => s.id === mappedDb.serverId || s.hostname === mappedDb.serverHostname) ||
        null;
      setAssociatedServer(matchedServer);
      setTimeseries(Array.isArray(tsRes?.data?.points) ? tsRes.data.points : []);

      const logs = Array.isArray(auditRes?.data) ? auditRes.data : [];
      setAuditEvents(logs.filter((l) => !l.database_id || l.database_id === id));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Database not found or inaccessible.');
      setDb(null);
    } finally {
      setLoading(false);
    }
  }, [id, timeRange]);

  useEffect(() => {
    void loadDatabaseDetails();
  }, [loadDatabaseDetails]);

  const togglePauseMonitoring = async () => {
    if (!db) return;
    const next = !isPaused;
    try {
      await apiClient.post(`/databases/${db.id}/${next ? 'disconnect' : 'metrics'}`, next ? {} : { active_connections: db.activeConnections ?? 0 }).catch(() => null);
    } catch {
      // Non-blocking UI pause toggle
    }
    setIsPaused(next);
    addToast(
      next ? 'Monitoring Paused' : 'Monitoring Resumed',
      `Telemetry polling for ${db.name} is now ${next ? 'paused' : 'active'}.`,
      next ? 'warning' : 'success'
    );
  };

  const handleDelete = async () => {
    if (!db) return;
    try {
      await apiClient.delete(`/databases/${db.id}`);
      addToast('Database Removed', `${db.name} has been removed from DBSentinel.`, 'info');
      navigate('/databases');
    } catch (err) {
      addToast('Delete Failed', err instanceof ApiError ? err.detail : 'Failed to remove database.', 'error');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !editDisplayName.trim()) return;
    try {
      const updated = await apiClient.put<any>(`/databases/${db.id}`, {
        name: editDisplayName.trim(),
        display_name: editDisplayName.trim(),
        max_connections: editMaxConnections,
      });
      setDb(mapDatabaseResponse(updated.data));
      setShowEditModal(false);
      addToast('Database Settings Updated', 'Connection bounds and alias updated.', 'success');
    } catch (err) {
      addToast('Update Failed', err instanceof ApiError ? err.detail : 'Failed to update settings.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCardGrid count={4} />
      </div>
    );
  }

  if (error || !db) {
    return (
      <div className="space-y-6">
        {error && <ErrorStateBanner message={error} onRetry={() => void loadDatabaseDetails()} />}
        <EmptyStateCard
          icon="database"
          title="Database Not Found"
          description="The requested database instance does not exist in your workspace or was removed."
          primaryAction={{
            label: 'Back to Databases',
            icon: 'arrow_back',
            onClick: () => navigate('/databases'),
          }}
        />
      </div>
    );
  }

  const latestPoint = timeseries[timeseries.length - 1] || null;
  const throughputData = timeseries.map((pt) => ({
    time: formatTimestampLabel(pt.timestamp),
    qps: pt.queries_per_sec ?? 0,
    latency: pt.latency_ms ?? 0,
  }));
  const hasTelemetry = db.activeConnections !== null || timeseries.length > 0;

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Navigation Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-theme-muted mb-1">
            <Link to="/databases" className="hover:text-blue-500 flex items-center gap-1 font-semibold">
              <span className="material-symbols-outlined text-[15px]">database</span>
              Databases
            </Link>
            <span>/</span>
            <span className="text-theme-text font-bold">{db.name}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-theme-text tracking-tight flex items-center gap-2">
              <span>{db.name}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                {db.engine} {db.version}
              </span>
            </h1>
            <StatusBadge status={isPaused ? 'warning' : db.health} />
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-theme-base border border-theme-border text-theme-muted">
              {db.environment}
            </span>
          </div>
          <p className="text-xs text-theme-muted mt-1 font-mono">
            Endpoint: {db.serverHostname} • Status: {db.statusMessage || db.lastMonitored}
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            to={`/explorer/${db.id}`}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">explore</span>
            <span>Open Explorer</span>
          </Link>
          <button
            type="button"
            onClick={togglePauseMonitoring}
            className={`px-3 py-1.5 rounded-lg border font-semibold transition-all flex items-center gap-1.5 ${
              isPaused
                ? 'bg-amber-500/10 text-amber-500 border-amber-500/30 hover:bg-amber-500/20'
                : 'border-theme-border hover:bg-theme-card text-theme-text'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              {isPaused ? 'play_arrow' : 'pause'}
            </span>
            <span>{isPaused ? 'Resume Monitoring' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadDatabaseDetails()}
            className="px-3 py-1.5 rounded-lg border border-theme-border hover:bg-theme-card text-theme-text font-semibold transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px] text-blue-500">refresh</span>
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            className="px-3 py-1.5 rounded-lg border border-theme-border hover:bg-theme-card text-theme-text font-semibold transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">tune</span>
            <span>Edit Config</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 font-semibold transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Top 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Active Connections"
          value={db.activeConnections !== null ? db.activeConnections : '—'}
          subValue={
            db.maxConnections !== null ? `/ ${db.maxConnections} pool` : 'Pending telemetry'
          }
          change={hasTelemetry ? 'Real-time session count' : 'Awaiting metrics'}
          trend="neutral"
          comparisonPeriod="latest check"
          icon="hub"
          colorScheme="blue"
          progressPercent={
            db.activeConnections !== null && db.maxConnections
              ? (db.activeConnections / db.maxConnections) * 100
              : 0
          }
        />

        <MetricCard
          title="Query Throughput"
          value={latestPoint?.queries_per_sec !== undefined && latestPoint?.queries_per_sec !== null ? Math.round(latestPoint.queries_per_sec) : '—'}
          subValue="QPS"
          change={latestPoint ? 'From time-series stream' : 'No samples yet'}
          trend="neutral"
          comparisonPeriod="current window"
          icon="speed"
          colorScheme="green"
          progressPercent={0}
        />

        <MetricCard
          title="Response Latency"
          value={latestPoint?.latency_ms !== undefined && latestPoint?.latency_ms !== null ? latestPoint.latency_ms.toFixed(2) : '—'}
          subValue={latestPoint?.latency_ms !== undefined ? 'ms' : 'No latency samples'}
          change={db.bufferHitRatio !== null ? `Buffer hit ${db.bufferHitRatio}%` : 'Awaiting metrics'}
          trend="neutral"
          comparisonPeriod="latest point"
          icon="timer"
          colorScheme="blue"
          progressPercent={0}
        />

        <MetricCard
          title="Allocated Storage"
          value={db.sizeGb !== null ? db.sizeGb : '—'}
          subValue={db.sizeGb !== null ? 'GB used' : 'Pending collector'}
          change={
            db.replicationLagMs !== null ? `Lag: ${db.replicationLagMs} ms` : 'Awaiting telemetry'
          }
          trend="neutral"
          comparisonPeriod="volume usage"
          icon="hard_drive"
          colorScheme="purple"
          progressPercent={0}
        />
      </div>

      {/* Underlying Server Host Relationship Card */}
      <div className="p-4 rounded-xl bg-theme-card border border-theme-border shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 border border-blue-500/20 text-blue-500 flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-[22px]">dns</span>
          </div>
          {associatedServer ? (
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-theme-muted uppercase font-bold tracking-wider">
                  Underlying Server Node (Host Relationship)
                </span>
              </div>
              <Link
                to="/servers"
                className="text-sm font-bold text-blue-500 hover:underline flex items-center gap-1"
              >
                <span>{associatedServer.hostname}</span>
                <span className="material-symbols-outlined text-[15px]">open_in_new</span>
              </Link>
              <span className="text-[11px] text-theme-muted font-mono">
                IP: {associatedServer.ipAddress} • Region: {associatedServer.region} • Agent: {associatedServer.agentVersion}
              </span>
            </div>
          ) : (
            <div>
              <span className="text-[10px] text-theme-muted uppercase font-bold tracking-wider block">
                Host Connection
              </span>
              <span className="text-sm font-bold text-theme-text">
                Standalone Endpoint ({db.serverHostname})
              </span>
              <span className="text-[11px] text-theme-muted block">
                No underlying host server attached to this database.
              </span>
            </div>
          )}
        </div>

        {associatedServer && (
          <div className="flex items-center gap-6 text-xs font-mono">
            <div>
              <span className="text-theme-muted block text-[10px] font-sans">Host CPU</span>
              <strong className="text-theme-text">
                {associatedServer.cpuUsagePercent !== null ? `${associatedServer.cpuUsagePercent}%` : '—'}
              </strong>
            </div>
            <div>
              <span className="text-theme-muted block text-[10px] font-sans">Host RAM</span>
              <strong className="text-theme-text">
                {associatedServer.ramUsagePercent !== null ? `${associatedServer.ramUsagePercent}%` : '—'}
              </strong>
            </div>
            <div>
              <span className="text-theme-muted block text-[10px] font-sans">Agent Heartbeat</span>
              <strong className="text-theme-text">{associatedServer.lastHeartbeat}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Telemetry Charts Row */}
      <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-theme-border">
          <div>
            <h3 className="text-sm font-bold text-theme-text">Live Throughput &amp; Latency Dynamics</h3>
            <p className="text-xs text-theme-muted mt-0.5">Transactions per second and latency response curve</p>
          </div>

          <div className="flex items-center bg-theme-base p-0.5 rounded-lg border border-theme-border text-xs">
            {(['15m', '1h', '6h', '24h', '7d'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setTimeRange(r)}
                className={`px-2 py-0.5 font-semibold rounded ${
                  timeRange === r ? 'bg-blue-600 text-white shadow-xs' : 'text-theme-muted hover:text-theme-text'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {throughputData.length > 0 ? (
          <div className="h-60 mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={throughputData}>
                <defs>
                  <linearGradient id="qpsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke={colors.textMuted} fontSize={10} />
                <YAxis yAxisId="left" stroke={colors.textMuted} fontSize={10} unit=" qps" />
                <YAxis yAxisId="right" orientation="right" stroke={colors.textMuted} fontSize={10} unit="ms" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: colors.tooltipBg,
                    borderColor: colors.tooltipBorder,
                    borderRadius: '8px',
                    color: colors.textPrimary,
                    fontSize: '12px',
                  }}
                />
                <Area yAxisId="left" type="monotone" dataKey="qps" stroke="#3B82F6" strokeWidth={2} fill="url(#qpsFill)" />
                <Area yAxisId="right" type="monotone" dataKey="latency" stroke="#10B981" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-8">
            <EmptyStateCard
              compact
              icon="monitoring"
              title="No Live Metrics Recorded Yet"
              description="Push real database telemetry via the metrics API or wait for a connected collector to populate time-series charts."
            />
          </div>
        )}
      </div>

      {/* Deep-Dive Tabs (Slow Queries, Locks, Tablespace, Audit Events) */}
      <div className="bg-theme-card rounded-xl border border-theme-border shadow-card overflow-hidden">
        <div className="flex items-center border-b border-theme-border bg-theme-base/50 px-4 text-xs font-semibold overflow-x-auto custom-scrollbar">
          {[
            { id: 'slow-queries', label: 'Slow Query Profiler', icon: 'speed' },
            { id: 'locks', label: 'Locks & Deadlocks', icon: 'lock' },
            { id: 'tablespace', label: 'Storage & Top Tables', icon: 'hard_drive' },
            { id: 'events', label: 'Security & Audit Events', icon: 'verified_user' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 py-3 px-4 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-500 font-bold'
                  : 'border-transparent text-theme-muted hover:text-theme-text'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="p-5 text-xs">
          {activeTab === 'slow-queries' && (
            <EmptyStateCard
              compact
              icon="speed"
              title="No Slow Queries Recorded"
              description="No slow queries have been captured for this database yet."
            />
          )}

          {activeTab === 'locks' && (
            <EmptyStateCard
              compact
              icon="lock"
              title="No Lock Contention Telemetry"
              description="Active lock wait and deadlock events will appear here when collected."
            />
          )}

          {activeTab === 'tablespace' && (
            <EmptyStateCard
              compact
              icon="hard_drive"
              title="No Tablespace Statistics Available"
              description="Table footprint statistics are populated after live database introspection."
            />
          )}

          {activeTab === 'events' && (
            auditEvents.length === 0 ? (
              <EmptyStateCard
                compact
                icon="verified_user"
                title="No Audit Events Available"
                description="No security or administrative events recorded for this database yet."
              />
            ) : (
              <div className="divide-y divide-theme-border/60">
                {auditEvents.map((evt, idx) => (
                  <div key={evt.id || idx} className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      <span className="font-semibold text-theme-text">{evt.action}</span>
                      <span className="text-[10px] text-theme-muted">• {evt.actor}</span>
                    </div>
                    <span className="text-theme-muted text-[11px]">
                      {formatTimestampLabel(evt.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmationDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Remove Database Instance"
        subtitle="Destructive Action"
        variant="danger"
        confirmLabel="Confirm Removal"
        description={
          <span>
            Are you sure you want to remove{' '}
            <strong className="text-theme-text">{db.name}</strong> from your workspace?
          </span>
        }
      />

      {/* Edit Config Modal */}
      <ModalLayout
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        maxWidthClass="max-w-md"
        ariaLabel="Edit Database Configuration"
      >
        <ModalHeader
          title="Edit Database Configuration"
          subtitle={db.name}
          icon="tune"
          onClose={() => setShowEditModal(false)}
        />
        <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            <FormField
              label="Display Alias"
              required
              value={editDisplayName}
              onChange={(e) => setEditDisplayName(e.target.value)}
            />
            <FormField
              label="Max Connection Pool Capacity"
              required
              type="number"
              mono
              value={editMaxConnections}
              onChange={(e) => setEditMaxConnections(Number(e.target.value))}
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
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs"
                >
                  Save Changes
                </button>
              </>
            }
          />
        </form>
      </ModalLayout>
    </div>
  );
};
