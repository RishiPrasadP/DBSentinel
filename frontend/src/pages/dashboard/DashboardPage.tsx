import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { MetricCard } from '@/components/common/MetricCard';
import { ConnectionStackedChart } from '@/components/charts/ConnectionStackedChart';
import { QueryHeatmap } from '@/components/charts/QueryHeatmap';
import { DatabaseTimeline } from '@/components/charts/DatabaseTimeline';
import { AddDatabaseWizard } from '@/components/wizards/AddDatabaseWizard';
import { apiClient, ApiError } from '@/services/api/apiClient';
import {
  EmptyStateCard,
  ErrorStateBanner,
  SkeletonCardGrid,
} from '@/components/ui/EmptyStateCard';
import { AddServerWizard } from '@/components/wizards/AddServerWizard';
import {
  mapServerResponse,
  mapDatabaseResponse,
  formatTimestampLabel,
} from '@/utils/mappers';
import { ServerNode, DatabaseInstance } from '@/types';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

const timeRangeOptions = ['15m', '1h', '6h', '24h', '7d'];

const ENGINE_COLORS: Record<string, string> = {
  PostgreSQL: '#3B82F6',
  MySQL: '#0EA5E9',
  MariaDB: '#6366F1',
  MongoDB: '#10B981',
  'SQL Server': '#F59E0B',
};

export const DashboardPage: React.FC = () => {
  const { colors } = useTheme();
  const { addToast } = useToast();
  const [selectedRange, setSelectedRange] = useState<string>('1h');
  const [serverSearch, setServerSearch] = useState<string>('');
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState<boolean>(false);
  const [serverWizardOpen, setServerWizardOpen] = useState<boolean>(false);

  const { isAuthenticated, isInitializing } = useAuth();

  const [overview, setOverview] = useState<any>(null);
  const [databases, setDatabases] = useState<DatabaseInstance[]>([]);
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [timeseriesPoints, setTimeseriesPoints] = useState<any[]>([]);

  const fetchDashboardData = React.useCallback(async (range: string, showSpinner = false) => {
    if (!isAuthenticated || isInitializing) return;
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const [ovRes, dbRes, srvRes, alertRes, auditRes] = await Promise.all([
        apiClient.get<any>('/overview'),
        apiClient.get<any[]>('/databases'),
        apiClient.get<any[]>('/servers'),
        apiClient.get<any[]>('/alerts'),
        apiClient.get<any[]>('/security/audit-logs').catch(() => ({ data: [] })),
      ]);

      const rawDbs = Array.isArray(dbRes?.data) ? dbRes.data : [];
      const rawSrvs = Array.isArray(srvRes?.data) ? srvRes.data : [];
      const mappedDbs = rawDbs.map(mapDatabaseResponse);
      const mappedSrvs = rawSrvs.map(mapServerResponse);

      setOverview(ovRes?.data || null);
      setDatabases(mappedDbs);
      setServers(mappedSrvs);
      setAlerts(Array.isArray(alertRes?.data) ? alertRes.data : []);
      setAuditLogs(Array.isArray(auditRes?.data) ? auditRes.data : []);

      // Fetch real timeseries only if a registered target exists
      const target = mappedDbs[0]
        ? { id: mappedDbs[0].id, type: 'database' }
        : mappedSrvs[0]
        ? { id: mappedSrvs[0].id, type: 'server' }
        : null;

      if (target) {
        try {
          const tsRes = await apiClient.get<any>(
            `/metrics/timeseries?target_id=${encodeURIComponent(target.id)}&target_type=${target.type}&time_range=${encodeURIComponent(range)}`
          );
          setTimeseriesPoints(Array.isArray(tsRes?.data?.points) ? tsRes.data.points : []);
        } catch {
          setTimeseriesPoints([]);
        }
      } else {
        setTimeseriesPoints([]);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        return;
      }
      const msg = err instanceof ApiError ? err.detail : 'Unable to load dashboard workspace.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isInitializing]);

  React.useEffect(() => {
    if (!isAuthenticated || isInitializing) return;
    void fetchDashboardData(selectedRange, true);
  }, [fetchDashboardData, selectedRange, isAuthenticated, isInitializing]);

  const handleRefresh = () => {
    setRefreshing(true);
    void fetchDashboardData(selectedRange, false).finally(() => {
      setRefreshing(false);
      addToast('Telemetry Synchronized', 'Synced live telemetry for your registered workspace.', 'success');
    });
  };

  const filteredServers = servers.filter(
    (srv) =>
      srv.hostname.toLowerCase().includes(serverSearch.toLowerCase()) ||
      srv.ipAddress.toLowerCase().includes(serverSearch.toLowerCase()) ||
      srv.region.toLowerCase().includes(serverSearch.toLowerCase())
  );

  const hasInfra = databases.length > 0 || servers.length > 0;
  const hasTelemetryData = Boolean(overview?.has_data);

  const totalInstances = overview?.total_instances ?? databases.length;
  const healthyInstances =
    overview?.healthy_instances ?? databases.filter((d) => d.health === 'healthy').length;
  const criticalInstances =
    overview?.critical_instances ?? databases.filter((d) => d.health === 'critical').length;
  const activeAlertsCount =
    overview?.active_alerts ?? alerts.filter((a) => (a.status || '').toLowerCase() !== 'resolved').length;
  const activeConnections = overview?.active_connections ?? null;
  const avgLatencyMs = overview?.avg_query_latency_ms ?? null;
  const dbCpuPct = overview?.database_cpu_percent ?? null;
  const memUsagePct = overview?.memory_usage_percent ?? null;
  const storageUsagePct = overview?.storage_usage_percent ?? null;

  const engineCounts = databases.reduce<Record<string, number>>((acc, d) => {
    acc[d.engine] = (acc[d.engine] || 0) + 1;
    return acc;
  }, {});

  const engineData = Object.entries(engineCounts).map(([name, count]) => ({
    name,
    count,
    value: databases.length > 0 ? Math.round((count / databases.length) * 100) : 0,
    color: ENGINE_COLORS[name] || '#64748B',
  }));

  const perfChartData = timeseriesPoints.map((pt) => ({
    time: formatTimestampLabel(pt.timestamp),
    throughput: pt.queries_per_sec ?? 0,
    latency: pt.latency_ms ?? 0,
  }));

  const connectionSeries = timeseriesPoints.map((pt) => ({
    time: formatTimestampLabel(pt.timestamp),
    successful: pt.active_connections ?? 0,
    rejected: pt.error_count ?? 0,
    waitingLocks: 0,
  }));

  const timelineEvents = auditLogs.slice(0, 8).map((log, idx) => ({
    id: log.id || `evt-${idx}`,
    time: formatTimestampLabel(log.timestamp),
    category: (log.category || 'EVENT').toUpperCase(),
    title: log.action || log.description || 'Database event',
    database: log.database_name || log.target_name || 'Workspace',
    severity: (log.severity || 'low') as 'low' | 'medium' | 'high' | 'critical',
  }));

  const maxQps = perfChartData.reduce((mx, d) => Math.max(mx, d.throughput), 0);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Fleet Overview"
        subtitle="Global database cluster telemetry, node availability, and engine distributions"
        badge={
          hasInfra ? (
            <span
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${
                hasTelemetryData
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  hasTelemetryData ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              ></span>
              {hasTelemetryData
                ? `${totalInstances} DB${totalInstances === 1 ? '' : 's'} • ${servers.length} Server${servers.length === 1 ? '' : 's'}`
                : 'Monitoring Pending'}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-theme-card text-theme-muted border border-theme-border text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-slate-400"></span>
              No Resources Registered
            </span>
          )
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-border text-xs font-medium text-theme-muted hover:text-theme-text hover:bg-theme-card transition-all disabled:opacity-50"
              title="Refresh telemetry"
            >
              <span className={`material-symbols-outlined text-[16px] ${refreshing ? 'animate-spin text-blue-500' : ''}`}>
                refresh
              </span>
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setServerWizardOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-border text-xs font-semibold text-theme-text hover:bg-theme-card transition-all"
            >
              <span className="material-symbols-outlined text-[16px]">dns</span>
              Add Server
            </button>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs hover:shadow-blue-500/20 transition-all"
            >
              <span className="material-symbols-outlined text-[16px]">add_circle</span>
              Add Database Cluster
            </button>
          </div>
        }
      />

      <AddDatabaseWizard
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onSuccess={() => {
          void fetchDashboardData(selectedRange, false);
        }}
      />

      <AddServerWizard
        isOpen={serverWizardOpen}
        onClose={() => setServerWizardOpen(false)}
        onSuccess={() => {
          void fetchDashboardData(selectedRange, false);
        }}
      />

      {error && (
        <ErrorStateBanner
          message={error}
          onRetry={() => {
            void fetchDashboardData(selectedRange, true);
          }}
        />
      )}

      {loading && <SkeletonCardGrid count={4} />}

      {!loading && !hasInfra && (
        <EmptyStateCard
          icon="cloud_queue"
          title="Your DBSentinel Workspace is Empty"
          description="Register your first host server or database cluster to begin collecting real-time metrics, latency profiles, and security telemetry."
          primaryAction={{
            label: 'Add Database Cluster',
            icon: 'add_circle',
            onClick: () => setWizardOpen(true),
          }}
          secondaryAction={{
            label: 'Add Host Server',
            icon: 'dns',
            onClick: () => setServerWizardOpen(true),
          }}
        />
      )}

      {/* 8 Complete KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total DB Instances"
          value={totalInstances}
          subValue={
            engineData.length > 0
              ? `${engineData.length} Engine${engineData.length === 1 ? '' : 's'}`
              : '0 Engines'
          }
          change={hasInfra ? `${servers.length} host server${servers.length === 1 ? '' : 's'}` : 'No databases registered'}
          trend="neutral"
          comparisonPeriod="workspace total"
          icon="database"
          status={totalInstances > 0 ? 'normal' : 'normal'}
          colorScheme="blue"
          progressPercent={totalInstances > 0 ? 100 : 0}
        />

        <MetricCard
          title="Healthy Instances"
          value={healthyInstances}
          subValue={
            totalInstances > 0
              ? `${Math.round((healthyInstances / totalInstances) * 100)}% fleet ratio`
              : '0% ratio'
          }
          change={totalInstances > 0 ? `${healthyInstances} healthy` : 'No active collectors'}
          trend="neutral"
          comparisonPeriod="live check"
          icon="check_circle"
          status={healthyInstances > 0 ? 'optimal' : 'normal'}
          colorScheme="green"
          progressPercent={totalInstances > 0 ? (healthyInstances / totalInstances) * 100 : 0}
        />

        <MetricCard
          title="Critical / Active Alerts"
          value={activeAlertsCount}
          subValue={criticalInstances > 0 ? `${criticalInstances} critical DBs` : '0 critical incidents'}
          change={activeAlertsCount > 0 ? 'Requires triage' : 'No active alerts'}
          trend={activeAlertsCount > 0 ? 'up' : 'neutral'}
          comparisonPeriod="open incidents"
          icon="error"
          status={activeAlertsCount > 0 || criticalInstances > 0 ? 'critical' : 'optimal'}
          colorScheme={activeAlertsCount > 0 || criticalInstances > 0 ? 'red' : 'green'}
          progressPercent={totalInstances > 0 && criticalInstances > 0 ? (criticalInstances / totalInstances) * 100 : 0}
        />

        <MetricCard
          title="Active Connections"
          value={activeConnections !== null ? activeConnections.toLocaleString() : '0'}
          subValue={hasTelemetryData ? 'live sessions' : 'No active telemetry'}
          change={hasTelemetryData ? 'Collected from targets' : 'Pending collector'}
          trend="neutral"
          comparisonPeriod="current snapshot"
          icon="hub"
          status={hasTelemetryData ? 'normal' : 'normal'}
          colorScheme="amber"
          progressPercent={0}
        />

        <MetricCard
          title="Avg Query Latency"
          value={avgLatencyMs !== null ? avgLatencyMs.toFixed(2) : '—'}
          subValue={avgLatencyMs !== null ? 'ms response' : 'No latency samples'}
          change={hasTelemetryData ? 'Measured SLA' : 'Awaiting metrics'}
          trend="neutral"
          comparisonPeriod="latest window"
          icon="speed"
          status={avgLatencyMs !== null ? 'optimal' : 'normal'}
          colorScheme="blue"
          progressPercent={0}
        />

        <MetricCard
          title="Database CPU"
          value={dbCpuPct !== null ? `${dbCpuPct.toFixed(1)}%` : '—'}
          subValue={hasTelemetryData ? 'Fleet utilization' : 'No CPU samples'}
          change={hasTelemetryData ? 'Collector reporting' : 'Pending collector'}
          trend="neutral"
          comparisonPeriod="host & DB average"
          icon="memory"
          status="normal"
          colorScheme="purple"
          progressPercent={dbCpuPct ?? 0}
        />

        <MetricCard
          title="Memory Consumption"
          value={memUsagePct !== null ? `${memUsagePct.toFixed(1)}%` : '—'}
          subValue={hasTelemetryData ? 'Allocated RAM' : 'No memory samples'}
          change={hasTelemetryData ? 'Collector reporting' : 'Pending collector'}
          trend="neutral"
          comparisonPeriod="current window"
          icon="memory_alt"
          status={memUsagePct !== null && memUsagePct > 80 ? 'warning' : 'normal'}
          colorScheme="amber"
          progressPercent={memUsagePct ?? 0}
        />

        <MetricCard
          title="Storage Utilization"
          value={storageUsagePct !== null ? `${storageUsagePct.toFixed(1)}%` : '—'}
          subValue={hasTelemetryData ? 'Disk usage' : 'No storage samples'}
          change={hasTelemetryData ? 'Collector reporting' : 'Pending collector'}
          trend="neutral"
          comparisonPeriod="disk volume"
          icon="hard_drive"
          status="normal"
          colorScheme="blue"
          progressPercent={storageUsagePct ?? 0}
        />
      </div>

      {/* Row 2: Performance Telemetry & Time Range Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Fleet Latency & Throughput Chart */}
        <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card lg:col-span-2 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-theme-border">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-theme-text">
                  Fleet Throughput &amp; Latency Dynamics
                </h3>
                {perfChartData.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                    Live Stream
                  </span>
                )}
              </div>
              <p className="text-xs text-theme-muted mt-0.5">
                Query transactions per second (QPS) and response latency profile
              </p>
            </div>

            {/* Time-Range Selector Buttons */}
            <div className="flex items-center bg-theme-base p-0.5 rounded-lg border border-theme-border">
              {timeRangeOptions.map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => {
                    setSelectedRange(range);
                    addToast('Time Range Updated', `Telemetry scaled to last ${range}.`, 'info');
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                    selectedRange === range
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-theme-muted hover:text-theme-text'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          {perfChartData.length > 0 ? (
            <div className="h-64 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={perfChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="qpsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="latGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" stroke={colors.textMuted} fontSize={11} tickLine={false} />
                  <YAxis
                    yAxisId="left"
                    stroke={colors.textMuted}
                    fontSize={11}
                    tickLine={false}
                    unit=" qps"
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke={colors.textMuted}
                    fontSize={11}
                    tickLine={false}
                    unit="ms"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: colors.tooltipBg,
                      borderColor: colors.tooltipBorder,
                      borderRadius: '8px',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                      color: colors.textPrimary,
                      fontSize: '12px',
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                    iconType="circle"
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    name="Throughput (QPS)"
                    dataKey="throughput"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#qpsGrad)"
                  />
                  <Area
                    yAxisId="right"
                    type="monotone"
                    name="Latency (ms)"
                    dataKey="latency"
                    stroke="#10B981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#latGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-8">
              <EmptyStateCard
                compact
                icon="monitoring"
                title="No Throughput & Latency Samples"
                description={
                  hasInfra
                    ? 'Waiting for the monitoring collector to push real telemetry samples.'
                    : 'Register a database cluster to start capturing throughput and latency profiles.'
                }
                primaryAction={
                  !hasInfra
                    ? { label: 'Add Database Cluster', icon: 'add_circle', onClick: () => setWizardOpen(true) }
                    : undefined
                }
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-theme-border text-xs text-theme-muted">
            <span className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${perfChartData.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
              {perfChartData.length > 0
                ? `${perfChartData.length} real samples in window`
                : 'No telemetry samples in selected range'}
            </span>
            <span className="tabular-nums font-mono">
              Max QPS: {perfChartData.length > 0 ? maxQps.toLocaleString() : '—'}
            </span>
          </div>
        </div>

        {/* Database Engine Distribution */}
        <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-theme-text">
                Database Engine Mix
              </h3>
              <span className="text-xs text-theme-muted">{databases.length} Total</span>
            </div>
            <p className="text-xs text-theme-muted mt-0.5">
              Multi-engine topology breakdown across your workspace
            </p>
          </div>

          {engineData.length > 0 ? (
            <>
              <div className="h-52 flex items-center justify-center my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={engineData}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {engineData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} stroke={colors.card} strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [`${value}% share`, name]}
                      contentStyle={{
                        backgroundColor: colors.tooltipBg,
                        borderColor: colors.tooltipBorder,
                        borderRadius: '8px',
                        color: colors.textPrimary,
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-theme-border">
                {engineData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between p-1.5 rounded-lg bg-theme-base border border-theme-border/50 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-theme-muted truncate">{item.name}</span>
                    </div>
                    <span className="font-semibold text-theme-text tabular-nums">{item.value}%</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="py-8">
              <EmptyStateCard
                compact
                icon="pie_chart"
                title="No Databases Registered"
                description="Engine distribution will appear once you register database instances."
              />
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Connection Trends & Query Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ConnectionStackedChart data={connectionSeries} />
        <QueryHeatmap data={[]} databaseCount={databases.length} />
      </div>

      {/* Row 4: Fleet Server Table & Cluster Event Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cluster Server Fleet Table (2 cols) */}
        <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card lg:col-span-2 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-theme-text">
                  Server Fleet &amp; Node Health
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                  {filteredServers.length} Registered
                </span>
              </div>
              <p className="text-xs text-theme-muted mt-0.5">
                Real-time node telemetry, agent heartbeat and resource footprint
              </p>
            </div>

            {/* Quick search input */}
            <div className="relative w-full sm:w-56">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                search
              </span>
              <input
                type="text"
                placeholder="Filter hostname or region..."
                value={serverSearch}
                onChange={(e) => setServerSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-theme-base border border-theme-border rounded-lg text-theme-text placeholder:text-theme-muted focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          {filteredServers.length === 0 ? (
            <EmptyStateCard
              compact
              icon="dns"
              title={servers.length === 0 ? 'No Servers Registered' : 'No Matching Servers'}
              description={
                servers.length === 0
                  ? 'Add a database host server to track CPU, memory, and agent heartbeats.'
                  : 'Try clearing the search filter.'
              }
              primaryAction={
                servers.length === 0
                  ? { label: 'Add Host Server', icon: 'dns', onClick: () => setServerWizardOpen(true) }
                  : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-theme-border text-theme-muted text-[11px] uppercase tracking-wider font-semibold">
                    <th className="py-2.5 px-3">Hostname / IP</th>
                    <th className="py-2.5 px-3">Region</th>
                    <th className="py-2.5 px-3">Agent</th>
                    <th className="py-2.5 px-3">CPU</th>
                    <th className="py-2.5 px-3">RAM</th>
                    <th className="py-2.5 px-3">Databases</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                    <th className="py-2.5 px-3 text-right">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme-border/60">
                  {filteredServers.map((srv) => {
                    const isMonitored =
                      srv.agentStatus === 'connected' && srv.cpuUsagePercent !== null;
                    return (
                      <tr key={srv.id} className="hover:bg-theme-base/60 transition-colors group">
                        <td className="py-3 px-3 font-medium text-theme-text">
                          <div className="font-semibold">{srv.hostname}</div>
                          <span className="font-mono text-[11px] text-theme-muted">
                            {srv.ipAddress}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-theme-muted">{srv.region}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`flex items-center gap-1.5 font-semibold ${
                              srv.agentStatus === 'connected' ? 'text-emerald-500' : 'text-amber-500'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                srv.agentStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                            ></span>
                            {srv.agentVersion || srv.agentStatus}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {isMonitored && srv.cpuUsagePercent !== null ? (
                            <div className="w-24">
                              <div className="flex justify-between text-[11px] mb-1 font-mono text-theme-text">
                                <span>{srv.cpuUsagePercent.toFixed(1)}%</span>
                              </div>
                              <div className="w-full h-1.5 bg-theme-base rounded-full overflow-hidden border border-theme-border/40">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    srv.cpuUsagePercent > 80
                                      ? 'bg-rose-500'
                                      : srv.cpuUsagePercent > 60
                                      ? 'bg-amber-500'
                                      : 'bg-blue-500'
                                  }`}
                                  style={{ width: `${srv.cpuUsagePercent}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-theme-muted font-mono">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-theme-muted tabular-nums">
                          {isMonitored && srv.ramUsagePercent !== null
                            ? `${srv.ramUsagePercent.toFixed(1)}%${srv.totalMemoryGb ? ` (${srv.totalMemoryGb} GB)` : ''}`
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-theme-text font-semibold">
                          {srv.databaseCount} {srv.databaseCount === 1 ? 'instance' : 'instances'}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <StatusBadge status={srv.health} />
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              addToast(
                                `Status: ${srv.hostname}`,
                                srv.agentStatus === 'connected'
                                  ? `Collector online (${srv.lastHeartbeat}).`
                                  : srv.statusMessage || 'Server registered — Collector not connected.',
                                srv.agentStatus === 'connected' ? 'success' : 'info'
                              )
                            }
                            className="p-1 rounded text-theme-muted hover:text-blue-500 hover:bg-theme-base border border-transparent hover:border-theme-border transition-all"
                            title="Inspect Collector Status"
                          >
                            <span className="material-symbols-outlined text-[16px]">troubleshoot</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Database Timeline Component (1 col) */}
        <DatabaseTimeline events={timelineEvents} />
      </div>
    </div>
  );
};
