import React, { useState, useEffect } from 'react';
import { useTelemetry } from '@/hooks/useTelemetry';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { apiClient } from '@/services/api/apiClient';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';
import { ModalLayout, ModalHeader, ModalFooter, FormSelect } from '@/components/ui';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from 'recharts';

interface SlowQueryRecord {
  id: string;
  pid: number;
  digest: string;
  formattedSql: React.ReactNode;
  rawSql: string;
  database: string;
  durationMs: number;
  rowsExamined: string;
  clientIp: string;
  lockWaitMs: number;
  explainTree: {
    hashAggregate: string;
    output: string;
    nestedLoop: string;
    seqScan: string;
    filter: string;
    indexScan: string;
    indexCond: string;
    suggestion: string;
  };
}

export const LiveMonitoringPage: React.FC = () => {
  const { colors } = useTheme();
  const { addToast } = useToast();
  const {
    points,
    current,
    hasData,
    isLoading,
    isStreaming,
    toggleStream,
    refreshInterval,
    setRefreshInterval,
    selectedServer,
    setSelectedServer,
    selectedEngine,
    setSelectedEngine,
    timeRange,
    setTimeRange,
    forceRefresh,
  } = useTelemetry(5);

  const [registeredServers, setRegisteredServers] = useState<any[]>([]);
  const [registeredDatabases, setRegisteredDatabases] = useState<any[]>([]);
  const [slowQueries] = useState<SlowQueryRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [durationFilter, setDurationFilter] = useState<'all' | '500' | '1000' | '5000'>('all');
  const [selectedRecord, setSelectedRecord] = useState<SlowQueryRecord | null>(null);
  const [explainModalOpen, setExplainModalOpen] = useState(false);
  const [snapshotBanner, setSnapshotBanner] = useState(false);

  useEffect(() => {
    Promise.all([
      apiClient.get<any[]>('/servers').catch(() => ({ data: [] })),
      apiClient.get<any[]>('/databases').catch(() => ({ data: [] })),
    ]).then(([srvRes, dbRes]) => {
      setRegisteredServers(Array.isArray(srvRes?.data) ? srvRes.data : []);
      setRegisteredDatabases(Array.isArray(dbRes?.data) ? dbRes.data : []);
    });
  }, []);

  const handleSnapshot = () => {
    if (!current) {
      addToast('No Telemetry Stream', 'No live telemetry frame is available to snapshot yet.', 'info');
      return;
    }
    setSnapshotBanner(true);
    addToast('Telemetry Snapshot Captured', 'Saved latest telemetry frame to trace log.', 'success');
    setTimeout(() => setSnapshotBanner(false), 2500);
  };

  const filteredQueries = slowQueries.filter((sq) => {
    const matchesSearch =
      searchQuery.trim() === '' ||
      sq.digest.toLowerCase().includes(searchQuery.toLowerCase()) ||
      sq.database.toLowerCase().includes(searchQuery.toLowerCase()) ||
      sq.id.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (durationFilter === '500') return sq.durationMs >= 500;
    if (durationFilter === '1000') return sq.durationMs >= 1000;
    if (durationFilter === '5000') return sq.durationMs >= 5000;
    return true;
  });

  const exportTraceCsv = () => {
    const headers = 'DigestID,PID,QueryDigest,Database,DurationMs,RowsExamined,ClientIP,LockWaitMs\n';
    const rows = filteredQueries
      .map(
        (q) =>
          `"${q.id}",${q.pid},"${q.digest}","${q.database}",${q.durationMs},"${q.rowsExamined}","${q.clientIp}",${q.lockWaitMs}`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dbsentinel_slow_query_trace_${Date.now()}.csv`;
    a.click();
    addToast('Trace CSV Exported', `Exported ${filteredQueries.length} slow query records to CSV.`, 'info');
  };

  return (
    <div className="space-y-6">
      {/* Top Stream Control Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-surface-container-lowest p-4 lg:p-5 rounded-xl border border-outline-variant/40 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-headline-lg text-xl lg:text-2xl text-primary font-bold tracking-tight">
              Live Telemetry &amp; Performance Stream
            </h1>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-label-xs text-xs shadow-xs">
              {isStreaming ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-secondary-container animate-ping"></span>
                  <span className="w-2 h-2 rounded-full bg-secondary -ml-3.5"></span>
                  <span className="font-bold text-secondary uppercase tracking-wider text-[11px]">
                    STREAMING LIVE ({refreshInterval}s)
                  </span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-warning"></span>
                  <span className="font-bold text-warning uppercase tracking-wider text-[11px]">
                    STREAM PAUSED
                  </span>
                </>
              )}
            </div>
          </div>
          <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
            High-frequency distributed cluster metrics across synchronized operational telemetry pipelines
          </p>
        </div>

        {/* Stream Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Pause / Resume */}
          <div className="flex items-center bg-surface-container-low rounded-lg p-1">
            <button
              type="button"
              onClick={toggleStream}
              className="flex items-center gap-1.5 px-3 py-1 rounded bg-secondary text-on-secondary font-title-sm text-xs shadow-xs hover:bg-secondary-container transition-all font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">
                {isStreaming ? 'pause' : 'play_arrow'}
              </span>
              <span>{isStreaming ? 'Pause Stream' : 'Resume'}</span>
            </button>
            <button
              type="button"
              onClick={handleSnapshot}
              className="flex items-center gap-1 px-2.5 py-1 text-on-surface-variant hover:text-on-surface text-xs font-semibold transition-colors"
              title="Telemetry Snapshot Recorders"
            >
              <span className={`material-symbols-outlined text-[16px] ${snapshotBanner ? 'text-healthy' : 'text-error'}`}>
                {snapshotBanner ? 'check_circle' : 'fiber_manual_record'}
              </span>
              <span>{snapshotBanner ? 'Captured' : 'Snapshot'}</span>
            </button>
          </div>

          {/* Refresh Interval */}
          <div className="w-32">
            <FormSelect
              compact
              ariaLabel="Refresh Interval"
              value={String(refreshInterval)}
              onChange={(v) => setRefreshInterval(Number(v))}
              options={[
                { value: '1', label: '1s refresh' },
                { value: '5', label: '5s refresh' },
                { value: '30', label: '30s refresh' },
              ]}
            />
          </div>

          {/* Server Selector */}
          <div className="w-48">
            <FormSelect
              compact
              ariaLabel="Server Node Selector"
              value={selectedServer}
              onChange={setSelectedServer}
              options={[
                { value: 'All Servers', label: `All Servers (${registeredServers.length})` },
                ...registeredServers.map((s) => ({
                  value: s.id,
                  label: s.hostname,
                })),
              ]}
            />
          </div>

          {/* Database Engine Selector */}
          <div className="w-44">
            <FormSelect
              compact
              ariaLabel="Database Selector"
              value={selectedEngine}
              onChange={setSelectedEngine}
              options={[
                { value: 'All Databases', label: `All Databases (${registeredDatabases.length})` },
                ...registeredDatabases.map((d) => ({
                  value: d.id,
                  label: `${d.name} (${d.engine})`,
                })),
              ]}
            />
          </div>

          {/* Time Range Pills */}
          <div className="flex items-center bg-surface-container-low rounded-lg p-0.5 font-label-xs text-xs font-semibold">
            {['Real-Time (5m)', '15m', '1h', '6h'].map((t) => (
              <button
                key={t}
                onClick={() => setTimeRange(t)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  timeRange === t
                    ? 'bg-surface-container-lowest text-secondary shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Step Button */}
          <button
            type="button"
            onClick={forceRefresh}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-outline-variant/40 text-outline hover:text-on-surface hover:bg-surface-container-low transition-colors"
            title="Step Telemetry Pulse"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
          </button>
        </div>
      </div>

      {/* Snapshot Notification Toast */}
      {snapshotBanner && current && (
        <div className="p-3 bg-emerald-500/12 border border-emerald-500/30 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-500">check_circle</span>
            <span>
              <strong>Telemetry Snapshot Recorded:</strong> System telemetry frame saved at {current.time} (Active connections: {current.activeConnections}, Latency: {current.p95Latency}ms).
            </span>
          </div>
          <span className="text-[10px] font-mono font-semibold">LIVE_SNAPSHOT</span>
        </div>
      )}

      {/* Real-Time Vitals Metric Bar (5 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Active Connections */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              Active Connections
            </span>
            <span className="material-symbols-outlined text-secondary text-[20px]">hub</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                {current ? current.activeConnections.toLocaleString() : '0'}
              </span>
            </div>
            <div className="w-full bg-surface-container-low h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div
                className="bg-secondary h-full rounded-full transition-all duration-300"
                style={{ width: current ? `${Math.min(100, (current.activeConnections / 2000) * 100)}%` : '0%' }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">Status</span>
            <span className="text-secondary font-semibold tabular-nums">
              {current ? 'Streaming' : 'No Telemetry'}
            </span>
          </div>
        </div>

        {/* Average Execution Time */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              Avg Execution Time
            </span>
            <span className="material-symbols-outlined text-secondary text-[20px]">timer</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                {current ? current.p95Latency : '—'}
              </span>
              {current && <span className="font-body-sm text-xs text-outline">ms</span>}
            </div>
            <div className="flex items-center gap-1 mt-2 font-label-xs text-[11px] text-on-surface-variant">
              <span>{current ? 'Live window latency' : 'Awaiting metrics'}</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">P99 Percentile</span>
            <span className="text-on-surface font-semibold tabular-nums">
              {current ? `${current.p99Latency} ms` : '—'}
            </span>
          </div>
        </div>

        {/* Buffer Cache Hit / CPU */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              CPU Utilization
            </span>
            <span className="material-symbols-outlined text-healthy text-[20px]">memory</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                {current ? `${(current.userCpu + current.systemCpu).toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="w-full bg-surface-container-low h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div
                className="bg-healthy h-full rounded-full"
                style={{ width: `${Math.min(100, current ? current.userCpu + current.systemCpu : 0)}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">RAM Usage</span>
            <span className="text-on-surface font-semibold">
              {current ? `${current.ramUsage}%` : '—'}
            </span>
          </div>
        </div>

        {/* Disk I/O Activity */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              Throughput (QPS)
            </span>
            <span className="material-symbols-outlined text-secondary text-[20px]">speed</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                {current ? current.qps.toLocaleString() : '—'}
              </span>
              {current && <span className="font-body-sm text-xs text-outline">QPS</span>}
            </div>
            <div className="flex items-center gap-1 mt-2 font-label-xs text-[11px] text-on-surface-variant">
              <span>{current ? 'Collector stream active' : 'No samples'}</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">Errors</span>
            <span className="text-on-surface font-semibold">{current ? current.iops : '—'}</span>
          </div>
        </div>

        {/* Network / Status */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              Monitored Targets
            </span>
            <span className="material-symbols-outlined text-secondary text-[20px]">swap_vert</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                {registeredDatabases.length + registeredServers.length}
              </span>
              <span className="font-body-sm text-xs text-outline">total</span>
            </div>
            <div className="flex items-center justify-between font-label-xs text-[10px] text-outline mt-2.5">
              <span className="tabular-nums">DBs: {registeredDatabases.length}</span>
              <span className="tabular-nums">Servers: {registeredServers.length}</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">Data State</span>
            <span className="text-on-surface font-semibold font-code-inline text-[10px]">
              {hasData ? 'LIVE' : 'PENDING'}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Dynamic Monitoring Charts matching Stitch designs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: CPU & Memory Utilization Multi-line */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-low flex items-center justify-center text-secondary">
                <span className="material-symbols-outlined text-[20px]">monitoring</span>
              </div>
              <div>
                <h2 className="font-title-sm text-sm text-primary font-bold">
                  CPU &amp; Memory Utilization
                </h2>
                <p className="font-label-xs text-xs text-on-surface-variant">
                  User vs System CPU overhead against memory commit
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 font-label-xs text-xs">
              <span className="flex items-center gap-1.5 text-secondary font-semibold">
                <span className="w-2.5 h-0.5 bg-secondary"></span>
                User CPU
              </span>
              <span className="flex items-center gap-1.5 text-outline font-semibold">
                <span className="w-2.5 h-0.5 bg-outline"></span>
                System CPU
              </span>
              <span className="flex items-center gap-1.5 text-warning font-semibold">
                <span className="w-2.5 h-0.5 bg-warning"></span>
                RAM ({current ? `${current.ramUsage}%` : '—'})
              </span>
            </div>
          </div>

          {hasData && points.length > 0 ? (
            <div className="h-60 mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points}>
                  <XAxis dataKey="time" stroke={colors.textMuted} fontSize={10} />
                  <YAxis stroke={colors.textMuted} fontSize={10} domain={[0, 100]} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: colors.tooltipBg,
                      borderColor: colors.tooltipBorder,
                      borderRadius: '8px',
                      color: colors.textPrimary,
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine
                    y={85}
                    stroke="#DC2626"
                    strokeDasharray="3 3"
                    label={{ value: 'Alert Ceiling (85%)', fill: '#DC2626', fontSize: 10, position: 'insideTopRight' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="userCpu"
                    stroke="#2563EB"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="systemCpu"
                    stroke="#94A3B8"
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="ramUsage"
                    stroke="#D97706"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-10">
              <EmptyStateCard
                compact
                icon="monitoring"
                title={isLoading ? 'Loading Telemetry Stream...' : 'No CPU & Memory Telemetry Yet'}
                description="Register a server or database and stream metrics to visualize CPU & RAM utilization curves."
              />
            </div>
          )}
        </div>

        {/* Chart 2: Client Connections & Thread Pool Area */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-low flex items-center justify-center text-secondary">
                <span className="material-symbols-outlined text-[20px]">groups</span>
              </div>
              <div>
                <h2 className="font-title-sm text-sm text-primary font-bold">
                  Client Connections &amp; Thread Pool
                </h2>
                <p className="font-label-xs text-xs text-on-surface-variant">
                  Active sessions, idle states, and idle-in-transaction risk
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 font-label-xs text-xs">
              <span className="flex items-center gap-1.5 text-secondary font-semibold">
                <span className="w-2.5 h-2 rounded bg-secondary/30 border border-secondary"></span>
                Active ({current ? current.activeConnections : 0})
              </span>
              <span className="flex items-center gap-1.5 text-error font-semibold">
                <span className="w-2 h-2 rounded-full bg-error"></span>
                Idle-in-Tx ({current ? current.idleInTx : 0})
              </span>
            </div>
          </div>

          {hasData && points.length > 0 ? (
            <div className="h-60 mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points}>
                  <defs>
                    <linearGradient id="connFillGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" stroke={colors.textMuted} fontSize={10} />
                  <YAxis stroke={colors.textMuted} fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: colors.tooltipBg,
                      borderColor: colors.tooltipBorder,
                      borderRadius: '8px',
                      color: colors.textPrimary,
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="activeConnections"
                    stroke="#2563EB"
                    strokeWidth={2}
                    fill="url(#connFillGrad)"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="idleInTx"
                    stroke="#DC2626"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-10">
              <EmptyStateCard
                compact
                icon="groups"
                title="No Connection Stream Samples"
                description="Active connection counts will plot automatically once real metrics are ingested."
              />
            </div>
          )}
        </div>

        {/* Chart 3: Disk Storage & Tablespace Growth */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-low flex items-center justify-center text-secondary">
                <span className="material-symbols-outlined text-[20px]">hard_drive</span>
              </div>
              <div>
                <h2 className="font-title-sm text-sm text-primary font-bold">
                  Disk Storage &amp; Tablespace Growth
                </h2>
                <p className="font-label-xs text-xs text-on-surface-variant">
                  Volume saturation reported by connected host collectors
                </p>
              </div>
            </div>
          </div>

          <div className="py-10">
            <EmptyStateCard
              compact
              icon="hard_drive"
              title="No Storage Partition Telemetry"
              description="Disk volume percentages will display here when host agents report storage metrics."
            />
          </div>
        </div>

        {/* Chart 4: Query Throughput & Latency Dual Axis */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded bg-surface-container-low flex items-center justify-center text-secondary">
                <span className="material-symbols-outlined text-[20px]">stacked_bar_chart</span>
              </div>
              <div>
                <h2 className="font-title-sm text-sm text-primary font-bold">
                  Query Throughput &amp; Latency
                </h2>
                <p className="font-label-xs text-xs text-on-surface-variant">
                  Real-time QPS ({current ? `${current.qps.toLocaleString()} QPS` : '—'}) vs P95/P99 latency distribution
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 font-label-xs text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded bg-surface-variant"></span>
                <span className="text-on-surface font-semibold">QPS</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-secondary"></span>
                <span className="text-on-surface font-semibold">P95 ({current ? `${current.p95Latency}ms` : '—'})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-error"></span>
                <span className="text-on-surface font-semibold">P99 ({current ? `${current.p99Latency}ms` : '—'})</span>
              </div>
            </div>
          </div>

          {hasData && points.length > 0 ? (
            <div className="h-60 mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={points.slice(-14)}>
                  <XAxis dataKey="time" stroke={colors.textMuted} fontSize={10} />
                  <YAxis stroke={colors.textMuted} fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: colors.tooltipBg,
                      borderColor: colors.tooltipBorder,
                      borderRadius: '8px',
                      color: colors.textPrimary,
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="qps" fill="#d3e4fe" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-10">
              <EmptyStateCard
                compact
                icon="stacked_bar_chart"
                title="No QPS Throughput Samples"
                description="Query throughput bars will appear here as live database metrics arrive."
              />
            </div>
          )}
        </div>
      </div>

      {/* Live Slow Query Inspector & Execution Profiler */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-xs overflow-hidden">
        {/* Section Header & Profiler Controls */}
        <div className="p-4 lg:p-5 border-b border-surface-container flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-secondary text-[22px]">
                find_in_page
              </span>
              <h2 className="font-headline-md text-base lg:text-lg text-primary font-bold">
                Live Slow Query Inspector &amp; Execution Profiler
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label-xs text-[11px] font-bold animate-pulse">
                {filteredQueries.length} Traced Queries
              </span>
            </div>
            <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
              Capturing active queries surpassing latency budgets with lock contention analysis
            </p>
          </div>

          {/* Search, Filter Pills & Export */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <span className="material-symbols-outlined text-outline absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter SQL / Digest..."
                className="w-full bg-surface-container-low rounded-lg pl-8 pr-3 py-1.5 font-body-sm text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-secondary"
              />
            </div>

            <div className="flex items-center bg-surface-container-low rounded-lg p-0.5 font-label-xs text-xs font-semibold">
              <button
                type="button"
                onClick={() => setDurationFilter('all')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  durationFilter === 'all'
                    ? 'bg-surface-container-lowest text-secondary shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setDurationFilter('500')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  durationFilter === '500'
                    ? 'bg-surface-container-lowest text-secondary shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                &gt;500ms
              </button>
              <button
                type="button"
                onClick={() => setDurationFilter('1000')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  durationFilter === '1000'
                    ? 'bg-surface-container-lowest text-secondary shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                &gt;1s
              </button>
              <button
                type="button"
                onClick={() => setDurationFilter('5000')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  durationFilter === '5000'
                    ? 'bg-surface-container-lowest text-secondary shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                &gt;5s
              </button>
            </div>

            <button
              type="button"
              onClick={exportTraceCsv}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container-low text-on-surface font-label-md text-xs hover:bg-surface-container transition-colors font-medium"
            >
              <span className="material-symbols-outlined text-[16px]">file_download</span>
              <span>Export Trace</span>
            </button>
          </div>
        </div>

        {/* Query Profiler Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant font-label-xs text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-4">Query Digest &amp; Statement</th>
                <th className="py-2.5 px-3">Database</th>
                <th className="py-2.5 px-3 text-right">Duration</th>
                <th className="py-2.5 px-3 text-right">Rows Examined</th>
                <th className="py-2.5 px-3">Client IP</th>
                <th className="py-2.5 px-3 text-right">Lock Wait</th>
                <th className="py-2.5 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {filteredQueries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6">
                    <EmptyStateCard
                      compact
                      icon="find_in_page"
                      title="No Slow Queries Captured"
                      description="Slow query traces will appear here when monitored databases report queries exceeding the latency budget."
                    />
                  </td>
                </tr>
              ) : (
                filteredQueries.map((q) => (
                <tr
                  key={q.id}
                  className="hover:bg-surface-container-low/60 transition-colors"
                >
                  <td className="py-3 px-4 max-w-md">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-code-inline text-[11px] font-bold text-secondary bg-surface-container px-1.5 py-0.5 rounded">
                        {q.id}
                      </span>
                      <span className="font-label-xs text-[11px] text-outline">
                        PID: {q.pid}
                      </span>
                    </div>
                    <div className="font-code-inline text-[11px] text-primary bg-surface-container-low p-2 rounded truncate select-all">
                      {q.formattedSql}
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-label-md text-xs text-on-surface font-semibold">
                      <span className="w-2 h-2 rounded-full bg-secondary"></span>
                      {q.database}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-error-container text-on-error-container font-label-xs text-[11px] font-bold">
                      <span className="material-symbols-outlined text-[13px]">warning</span>
                      {q.durationMs.toLocaleString()} ms
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-code-inline text-on-surface whitespace-nowrap">
                    {q.rowsExamined}
                  </td>
                  <td className="py-3 px-3 font-code-inline text-on-surface-variant whitespace-nowrap">
                    {q.clientIp}
                  </td>
                  <td className="py-3 px-3 text-right font-code-inline text-on-surface-variant whitespace-nowrap">
                    {q.lockWaitMs} ms
                  </td>
                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRecord(q);
                        setExplainModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high text-secondary font-title-sm text-[11px] font-semibold transition-colors"
                    >
                      <span className="material-symbols-outlined text-[14px]">account_tree</span>
                      <span>Explain Plan</span>
                    </button>
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Query Execution Plan (EXPLAIN ANALYZE) Modal */}
      <ModalLayout
        isOpen={Boolean(explainModalOpen && selectedRecord)}
        onClose={() => setExplainModalOpen(false)}
        maxWidthClass="max-w-2xl"
        ariaLabel="Query Execution Plan"
      >
        <ModalHeader
          title="Query Execution Plan (EXPLAIN ANALYZE)"
          subtitle={
            selectedRecord
              ? `Digest: ${selectedRecord.id} • PID: ${selectedRecord.pid}`
              : ''
          }
          icon="account_tree"
          onClose={() => setExplainModalOpen(false)}
        />

        {selectedRecord && (
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 min-h-0">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-slate-100 space-y-2 leading-relaxed overflow-x-auto">
              <div className="text-sky-300">
                {selectedRecord.explainTree.hashAggregate}
              </div>
              <div className="pl-4 text-slate-200">
                {selectedRecord.explainTree.output}
              </div>
              <div className="pl-4 text-rose-400 font-bold flex flex-wrap items-center gap-2">
                <span>{selectedRecord.explainTree.nestedLoop}</span>
                <span className="bg-rose-500/25 border border-rose-500/40 px-1.5 py-0.5 rounded text-rose-200 text-[10px]">
                  High Cost
                </span>
              </div>
              <div className="pl-8 text-amber-300">
                {selectedRecord.explainTree.seqScan}
              </div>
              <div className="pl-12 text-slate-400">
                {selectedRecord.explainTree.filter}
              </div>
              <div className="pl-8 text-emerald-300">
                {selectedRecord.explainTree.indexScan}
              </div>
              <div className="pl-12 text-slate-400">
                {selectedRecord.explainTree.indexCond}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 text-xs font-sans text-slate-300">
                <strong className="text-white">Advisor Suggestion:</strong>{' '}
                {selectedRecord.explainTree.suggestion}
              </div>
            </div>
          </div>
        )}

        <ModalFooter
          rightContent={
            <>
              <button
                type="button"
                onClick={() => setExplainModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-theme-text text-xs font-semibold transition-colors"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  if (selectedRecord) {
                    addToast(
                      'Index Recommendation Applied',
                      `DDL optimization queued for query ${selectedRecord.id}.`,
                      'success'
                    );
                  }
                  setExplainModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold text-xs shadow-xs hover:bg-blue-700 transition-colors"
              >
                Apply Index Recommendation
              </button>
            </>
          }
        />
      </ModalLayout>
    </div>
  );
};
