import React, { useState } from 'react';
import { useTelemetry } from '@/hooks/useTelemetry';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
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

const mockSlowQueryRecords: SlowQueryRecord[] = [
  {
    id: '0x8F9A2B3C',
    pid: 49102,
    digest: 'SELECT o.*, u.email, SUM(p.amount) FROM orders o JOIN users u ...',
    rawSql: `SELECT o.*, u.email, SUM(p.amount) 
FROM orders o 
JOIN users u ON o.user_id = u.id 
JOIN payments p ON p.order_id = o.id 
WHERE o.status = 'COMPLETED' 
GROUP BY o.customer_id;`,
    formattedSql: (
      <>
        <span className="text-secondary font-bold">SELECT</span> o.*, u.email, SUM(p.amount){' '}
        <span className="text-secondary font-bold">FROM</span> orders o{' '}
        <span className="text-secondary font-bold">JOIN</span> users u{' '}
        <span className="text-secondary font-bold">ON</span> o.user_id = u.id{' '}
        <span className="text-secondary font-bold">GROUP BY</span> o.customer_id
      </>
    ),
    database: 'customers_master',
    durationMs: 1420,
    rowsExamined: '1,842,900',
    clientIp: '10.142.18.94',
    lockWaitMs: 312,
    explainTree: {
      hashAggregate: '-> HashAggregate (cost=84920.12..85100.44 rows=18400 width=72)',
      output: 'Output: o.customer_id, count(*), sum(p.amount)',
      nestedLoop: '-> Nested Loop (cost=4.20..79210.00 rows=1842900 width=58) [High Sequential Scan Cost]',
      seqScan: '-> Seq Scan on orders o (cost=0.00..41200.00 rows=980000 width=36)',
      filter: "Filter: (o.status = 'COMPLETED'::order_status)",
      indexScan: '-> Index Scan using users_pkey on users u (cost=0.42..8.44 rows=1 width=24)',
      indexCond: 'Index Cond: (u.id = o.user_id)',
      suggestion: 'Create index on orders(customer_id, status) to eliminate sequential table scan.',
    },
  },
  {
    id: '0x3E1C7A9F',
    pid: 51208,
    digest: 'UPDATE inventory_stocks SET reserved_count = reserved_count + 1 ...',
    rawSql: `UPDATE inventory_stocks 
SET reserved_count = reserved_count + 1, updated_at = NOW() 
WHERE sku = 'SKU-ENT-SERVER-980' AND warehouse_id = 'WH-EAST-01';`,
    formattedSql: (
      <>
        <span className="text-secondary font-bold">UPDATE</span> inventory_stocks{' '}
        <span className="text-secondary font-bold">SET</span> reserved_count = reserved_count + 1{' '}
        <span className="text-secondary font-bold">WHERE</span> sku = 'SKU-ENT-SERVER-980'
      </>
    ),
    database: 'global_inventory_catalog',
    durationMs: 4820,
    rowsExamined: '42,000',
    clientIp: '10.142.22.104',
    lockWaitMs: 4210,
    explainTree: {
      hashAggregate: '-> Update on inventory_stocks (cost=0.42..8.45 rows=1 width=128)',
      output: 'Rows Affected: 1',
      nestedLoop: '-> Exclusive Lock Contention on row key (sku, warehouse_id)',
      seqScan: '-> Lock Wait timeout approaching threshold (4.21s)',
      filter: 'Key: (sku=SKU-ENT-SERVER-980)',
      indexScan: '-> Index Scan using idx_inventory_sku_wh',
      indexCond: 'Lock held by PID 48992 (transaction in progress)',
      suggestion: 'Commit or rollback blocking transaction #9401 in order_processing_engine.',
    },
  },
  {
    id: '0x99A410ED',
    pid: 62014,
    digest: 'SELECT pid, query, wait_event FROM pg_stat_activity WHERE state ...',
    rawSql: `SELECT pid, usename, client_addr, state, now() - query_start AS duration 
FROM pg_catalog.pg_stat_activity 
WHERE state != 'idle';`,
    formattedSql: (
      <>
        <span className="text-secondary font-bold">SELECT</span> pid, query, wait_event{' '}
        <span className="text-secondary font-bold">FROM</span> pg_stat_activity{' '}
        <span className="text-secondary font-bold">WHERE</span> state &lt;&gt; 'idle'
      </>
    ),
    database: 'customer_billing_db',
    durationMs: 820,
    rowsExamined: '124',
    clientIp: '10.142.18.12',
    lockWaitMs: 14,
    explainTree: {
      hashAggregate: '-> Function Scan on pg_stat_activity (cost=0.00..12.50 rows=100 width=180)',
      output: 'Direct memory buffer inspection',
      nestedLoop: '-> Normal internal system view aggregation',
      seqScan: '-> Memory scan across active backend connection slots',
      filter: "state != 'idle'",
      indexScan: '-> Builtin C-function pg_stat_get_activity()',
      indexCond: 'Internal catalog',
      suggestion: 'Routine administrative inspection. No optimization required.',
    },
  },
  {
    id: '0x7B29F411',
    pid: 38190,
    digest: 'SELECT * FROM audit_security_trail WHERE event_timestamp >= ...',
    rawSql: `SELECT * FROM audit_security_trail 
WHERE event_timestamp >= NOW() - INTERVAL '7 days' 
ORDER BY severity DESC;`,
    formattedSql: (
      <>
        <span className="text-secondary font-bold">SELECT</span> *{' '}
        <span className="text-secondary font-bold">FROM</span> audit_security_trail{' '}
        <span className="text-secondary font-bold">WHERE</span> event_timestamp &gt;= NOW() - INTERVAL '7 days'
      </>
    ),
    database: 'sentinel_audit_store',
    durationMs: 5410,
    rowsExamined: '3,480,200',
    clientIp: '10.142.20.12',
    lockWaitMs: 89,
    explainTree: {
      hashAggregate: '-> Sort (cost=142000.00..143500.00 rows=3480200 width=210)',
      output: 'Sorted by severity DESC, event_timestamp DESC',
      nestedLoop: '-> High Disk Spill in work_mem (spilled 142MB to disk)',
      seqScan: '-> Seq Scan on audit_security_trail',
      filter: "event_timestamp >= (now() - '7 days'::interval)",
      indexScan: '-> No suitable composite index on (event_timestamp, severity)',
      indexCond: 'Full partition scan required',
      suggestion: 'Add BRIN or B-tree index on audit_security_trail (event_timestamp, severity).',
    },
  },
];

export const LiveMonitoringPage: React.FC = () => {
  const { colors } = useTheme();
  const { addToast } = useToast();
  const {
    points,
    current,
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
  } = useTelemetry(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [durationFilter, setDurationFilter] = useState<'all' | '500' | '1000' | '5000'>('all');
  const [selectedRecord, setSelectedRecord] = useState<SlowQueryRecord | null>(null);
  const [explainModalOpen, setExplainModalOpen] = useState(false);
  const [snapshotBanner, setSnapshotBanner] = useState(false);

  const handleSnapshot = () => {
    setSnapshotBanner(true);
    addToast('Telemetry Snapshot Captured', 'Saved 10-second high frequency metrics burst to trace log.', 'success');
    setTimeout(() => setSnapshotBanner(false), 2500);
  };

  const filteredQueries = mockSlowQueryRecords.filter((sq) => {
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
          <div className="relative">
            <select
              aria-label="Refresh Interval"
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="bg-surface-container-low border border-outline-variant/40 rounded-lg pl-3 pr-7 py-1.5 font-label-md text-xs text-on-surface focus:outline-none appearance-none cursor-pointer"
            >
              <option value={1}>1s refresh</option>
              <option value={5}>5s refresh</option>
              <option value={30}>30s refresh</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2 top-2 text-[14px]">
              expand_more
            </span>
          </div>

          {/* Server Selector */}
          <div className="relative">
            <select
              aria-label="Server Node Selector"
              value={selectedServer}
              onChange={(e) => setSelectedServer(e.target.value)}
              className="bg-surface-container-low border border-outline-variant/40 rounded-lg pl-3 pr-7 py-1.5 font-label-md text-xs text-on-surface focus:outline-none appearance-none cursor-pointer"
            >
              <option>All Servers (48)</option>
              <option>prod-aurora-primary-01</option>
              <option>prod-pg-us-east-cluster</option>
              <option>edge-redis-stream-09</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2 top-2 text-[14px]">
              dns
            </span>
          </div>

          {/* Database Engine Selector */}
          <div className="relative">
            <select
              aria-label="Database Engine"
              value={selectedEngine}
              onChange={(e) => setSelectedEngine(e.target.value)}
              className="bg-surface-container-low border border-outline-variant/40 rounded-lg pl-3 pr-7 py-1.5 font-label-md text-xs text-on-surface focus:outline-none appearance-none cursor-pointer"
            >
              <option>All Engines</option>
              <option>PostgreSQL 16.2</option>
              <option>MySQL 8.4 Enterprise</option>
              <option>MongoDB Sharded</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2 top-2 text-[14px]">
              tune
            </span>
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
      {snapshotBanner && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-800 text-xs flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-600">check_circle</span>
            <span>
              <strong>Telemetry Snapshot Recorded:</strong> System telemetry frame saved at {current.time} (Active connections: {current.activeConnections}, Latency: {current.p95Latency}ms).
            </span>
          </div>
          <span className="text-[10px] font-mono font-semibold">SNAPSHOT_UUID_098F</span>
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
                {current.activeConnections.toLocaleString()}
              </span>
              <span className="font-body-sm text-xs text-outline tabular-nums">/ 2,000</span>
            </div>
            <div className="w-full bg-surface-container-low h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div
                className="bg-secondary h-full rounded-full transition-all duration-300"
                style={{ width: `${(current.activeConnections / 2000) * 100}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">Pool Utilization</span>
            <span className="text-secondary font-semibold tabular-nums">
              {((current.activeConnections / 2000) * 100).toFixed(1)}%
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
                {current.p95Latency}
              </span>
              <span className="font-body-sm text-xs text-outline">ms</span>
            </div>
            <div className="flex items-center gap-1 mt-2 font-label-xs text-[11px] text-healthy">
              <span className="material-symbols-outlined text-[14px]">trending_down</span>
              <span className="font-semibold">-14% vs 1h baseline</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">P99 Percentile</span>
            <span className="text-on-surface font-semibold tabular-nums">{current.p99Latency} ms</span>
          </div>
        </div>

        {/* Buffer Cache Hit */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              Buffer Cache Hit
            </span>
            <span className="material-symbols-outlined text-healthy text-[20px]">memory</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                99.4%
              </span>
            </div>
            <div className="w-full bg-surface-container-low h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div className="bg-healthy h-full rounded-full" style={{ width: '99.4%' }} />
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">Cache Health</span>
            <span className="text-healthy font-semibold">Optimal</span>
          </div>
        </div>

        {/* Disk I/O Activity */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              Disk I/O Activity
            </span>
            <span className="material-symbols-outlined text-secondary text-[20px]">speed</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                {(current.iops / 1000).toFixed(1)}k
              </span>
              <span className="font-body-sm text-xs text-outline">IOPS</span>
            </div>
            <div className="flex items-center gap-1 mt-2 font-label-xs text-[11px] text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px] text-secondary">sync</span>
              <span>Sync queue: 0 pending</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">Max Provisioned</span>
            <span className="text-on-surface font-semibold">64,000 IOPS</span>
          </div>
        </div>

        {/* Network Throughput */}
        <div className="bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-[11px] text-on-surface-variant uppercase tracking-wider font-semibold">
              Network Throughput
            </span>
            <span className="material-symbols-outlined text-secondary text-[20px]">swap_vert</span>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-metric-display text-2xl text-primary font-bold leading-none tabular-nums">
                1.34
              </span>
              <span className="font-body-sm text-xs text-outline">Gbps</span>
            </div>
            <div className="flex items-center justify-between font-label-xs text-[10px] text-outline mt-2.5">
              <span className="tabular-nums">In: {current.networkInMbps} MB/s</span>
              <span className="tabular-nums">Out: {current.networkOutMbps} MB/s</span>
            </div>
          </div>
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
            <span className="text-outline">Interface</span>
            <span className="text-on-surface font-semibold font-code-inline text-[10px]">eth0-10G</span>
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
                RAM ({current.ramUsage}%)
              </span>
            </div>
          </div>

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
                Active ({current.activeConnections})
              </span>
              <span className="flex items-center gap-1.5 text-error font-semibold">
                <span className="w-2 h-2 rounded-full bg-error"></span>
                Idle-in-Tx ({current.idleInTx})
              </span>
            </div>
          </div>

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
                <YAxis stroke={colors.textMuted} fontSize={10} domain={[0, 2200]} />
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
                  y={2000}
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  label={{ value: 'Pool Capacity (2,000)', fill: '#DC2626', fontSize: 10, position: 'top' }}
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
        </div>

        {/* Chart 3: Disk Storage & Tablespace Growth (Gauge Meters matching Stitch design) */}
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
                  Volume saturation and write-ahead log flush throughput
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-surface-container text-primary font-label-xs text-xs font-semibold">
              NVMe Gen4 • 1,500 GB
            </span>
          </div>

          {/* 3 Circular Radial Gauges from Stitch HTML */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3">
            {/* Gauge 1: /data */}
            <div className="flex flex-col items-center p-3 bg-surface-container-low rounded-xl">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-surface-variant/40"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                  />
                  <path
                    className="text-secondary"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray="74, 100"
                    strokeLinecap="round"
                    strokeWidth="3.5"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="font-title-sm text-sm text-primary font-bold leading-tight">74%</span>
                  <span className="font-label-xs text-[10px] text-on-surface-variant">Used</span>
                </div>
              </div>
              <span className="font-title-sm text-xs text-on-surface font-semibold mt-2">/data (pgdata)</span>
              <span className="font-label-xs text-[10px] text-outline font-mono">842 GB / 1.1 TB</span>
            </div>

            {/* Gauge 2: /wal */}
            <div className="flex flex-col items-center p-3 bg-surface-container-low rounded-xl">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-surface-variant/40"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                  />
                  <path
                    className="text-healthy"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray="38, 100"
                    strokeLinecap="round"
                    strokeWidth="3.5"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="font-title-sm text-sm text-primary font-bold leading-tight">38%</span>
                  <span className="font-label-xs text-[10px] text-on-surface-variant">Optimal</span>
                </div>
              </div>
              <span className="font-title-sm text-xs text-on-surface font-semibold mt-2">/wal (write-ahead)</span>
              <span className="font-label-xs text-[10px] text-outline font-mono">76 GB / 200 GB</span>
            </div>

            {/* Gauge 3: /backups */}
            <div className="flex flex-col items-center p-3 bg-surface-container-low rounded-xl">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-surface-variant/40"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                  />
                  <path
                    className="text-warning"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray="89, 100"
                    strokeLinecap="round"
                    strokeWidth="3.5"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="font-title-sm text-sm text-warning font-bold leading-tight">89%</span>
                  <span className="font-label-xs text-[10px] text-on-surface-variant">Prune Soon</span>
                </div>
              </div>
              <span className="font-title-sm text-xs text-on-surface font-semibold mt-2">/backups (snapshot)</span>
              <span className="font-label-xs text-[10px] text-outline font-mono">178 GB / 200 GB</span>
            </div>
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
                  Real-time QPS ({current.qps.toLocaleString()} QPS) vs P95/P99 latency distribution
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
                <span className="text-on-surface font-semibold">P95 ({current.p95Latency}ms)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-error"></span>
                <span className="text-on-surface font-semibold">P99 ({current.p99Latency}ms)</span>
              </div>
            </div>
          </div>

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
              {filteredQueries.map((q) => (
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
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Query Execution Plan (EXPLAIN ANALYZE) Modal matching Stitch design */}
      {explainModalOpen && selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
          <div className="bg-surface-container-lowest rounded-xl max-w-2xl w-full shadow-2xl border border-surface-container overflow-hidden animate-fade-in">
            {/* Modal Header */}
            <div className="p-4 bg-surface-container-low flex items-center justify-between border-b border-surface-container">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary">account_tree</span>
                <div>
                  <h3 className="font-title-sm text-sm text-primary font-bold">
                    Query Execution Plan (EXPLAIN ANALYZE)
                  </h3>
                  <span className="font-code-inline text-xs text-outline">
                    Digest: {selectedRecord.id} • PID: {selectedRecord.pid}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExplainModalOpen(false)}
                className="w-8 h-8 rounded flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Tree View Terminal in Deep Primary Container */}
            <div className="p-5 space-y-2 font-code-inline text-xs bg-primary text-on-primary max-h-96 overflow-y-auto leading-relaxed">
              <div className="text-secondary-fixed-dim">
                {selectedRecord.explainTree.hashAggregate}
              </div>
              <div className="pl-4 text-on-primary">
                {selectedRecord.explainTree.output}
              </div>
              <div className="pl-4 text-error font-bold flex items-center gap-2">
                <span>{selectedRecord.explainTree.nestedLoop}</span>
                <span className="bg-error/30 px-1 py-0.5 rounded text-white text-[10px]">
                  High Cost
                </span>
              </div>
              <div className="pl-8 text-on-primary-container">
                {selectedRecord.explainTree.seqScan}
              </div>
              <div className="pl-12 text-outline-variant">
                {selectedRecord.explainTree.filter}
              </div>
              <div className="pl-8 text-secondary-fixed">
                {selectedRecord.explainTree.indexScan}
              </div>
              <div className="pl-12 text-outline-variant">
                {selectedRecord.explainTree.indexCond}
              </div>

              <div className="mt-4 pt-3 border-t border-primary-container text-xs font-sans text-surface-variant">
                <strong>Advisor Suggestion:</strong> {selectedRecord.explainTree.suggestion}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 bg-surface-container-low flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExplainModalOpen(false)}
                className="px-3.5 py-1.5 rounded bg-surface-container text-on-surface font-title-sm text-xs font-semibold hover:bg-surface-container-high transition-colors"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  addToast(
                    'Index Recommendation Applied',
                    `DDL optimization queued for query ${selectedRecord.id}.`,
                    'success'
                  );
                  setExplainModalOpen(false);
                }}
                className="px-3.5 py-1.5 rounded bg-blue-600 text-white font-semibold text-xs shadow-xs hover:bg-blue-700 transition-colors"
              >
                Apply Index Recommendation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
