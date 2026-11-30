import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { mockDatabases, mockServers } from '@/services/mock/mockData';
import { DatabaseInstance } from '@/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { MetricCard } from '@/components/common/MetricCard';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

export const DatabaseDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { colors } = useTheme();
  const { addToast } = useToast();

  // Find database instance
  const initialDb = mockDatabases.find((d) => d.id === id) || mockDatabases[0];
  const [db, setDb] = useState<DatabaseInstance>(initialDb);
  const [timeRange, setTimeRange] = useState<'15m' | '1h' | '6h' | '24h' | '7d'>('1h');
  const [activeTab, setActiveTab] = useState<'slow-queries' | 'locks' | 'tablespace' | 'events'>('slow-queries');
  const [isPaused, setIsPaused] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState(db.name);
  const [editMaxConnections, setEditMaxConnections] = useState(db.maxConnections || 500);

  // Associated Server
  const associatedServer = mockServers.find(
    (s) => s.id === db.serverId || s.hostname === db.serverHostname
  ) || mockServers[0];

  const togglePauseMonitoring = () => {
    const next = !isPaused;
    setIsPaused(next);
    addToast(
      next ? 'Monitoring Suspended' : 'Monitoring Resumed',
      `Telemetry polling for ${db.name} is now ${next ? 'paused' : 'actively streaming'}.`,
      next ? 'warning' : 'success'
    );
  };

  const handleDelete = () => {
    addToast('Database Monitored Instance Removed', `${db.name} has been removed from DBSentinel.`, 'info');
    navigate('/databases');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setDb((prev) => ({ ...prev, name: editDisplayName, maxConnections: editMaxConnections }));
    setShowEditModal(false);
    addToast('Database Settings Updated', 'Connection bounds and alias updated.', 'success');
  };

  // Performance telemetry series based on time range
  const throughputData = [
    { time: '10:00', qps: 380, latency: 1.2 },
    { time: '10:10', qps: 420, latency: 1.4 },
    { time: '10:20', qps: 490, latency: 1.8 },
    { time: '10:30', qps: 520, latency: 2.1 },
    { time: '10:40', qps: 460, latency: 1.5 },
    { time: '10:50', qps: 410, latency: 1.3 },
    { time: '11:00', qps: 440, latency: 1.45 },
  ];

  const connectionBreakdown = [
    { name: 'Active Sessions', value: db.activeConnections || 18, color: '#3B82F6' },
    { name: 'Idle in Transaction', value: 3, color: '#F59E0B' },
    { name: 'Idle / Waiting Pool', value: 45, color: '#10B981' },
    { name: 'Lock Waiting', value: 1, color: '#EF4444' },
  ];

  const topTables = [
    { table: 'billing_invoices', sizeMb: 42800, rows: '14.2M', readPct: 68 },
    { table: 'customer_accounts', sizeMb: 18400, rows: '4.8M', readPct: 82 },
    { table: 'audit_event_logs', sizeMb: 64200, rows: '38.4M', readPct: 24 },
    { table: 'payment_transactions', sizeMb: 28900, rows: '9.1M', readPct: 76 },
  ];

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
            Endpoint: {db.serverHostname}:{db.engine === 'MySQL' ? 3306 : 5432} • Catalog: {db.name}
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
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
            onClick={() => addToast('Buffer Flush Diagnostic', `Sent diagnostic buffer pulse to ${db.name}. Buffer hit ratio: 99.4%.`, 'success')}
            className="px-3 py-1.5 rounded-lg border border-theme-border hover:bg-theme-card text-theme-text font-semibold transition-colors flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px] text-blue-500">troubleshoot</span>
            <span>Diagnostics</span>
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
          value={`${db.activeConnections || 18}`}
          subValue={`/ ${db.maxConnections || 500} pool`}
          change="+2 in 5m"
          trend="up"
          comparisonPeriod="vs last hour"
          icon="hub"
          colorScheme="blue"
          sparklineData={[12, 14, 15, 17, 16, 18]}
          progressPercent={((db.activeConnections || 18) / (db.maxConnections || 500)) * 100}
        />

        <MetricCard
          title="Query Throughput"
          value="440"
          subValue="QPS"
          change="+8.4% volume"
          trend="up"
          comparisonPeriod="vs 24h baseline"
          icon="speed"
          colorScheme="green"
          sparklineData={[380, 410, 450, 490, 430, 440]}
          progressPercent={88}
        />

        <MetricCard
          title="Response Latency (P95)"
          value="1.45"
          subValue="ms (P99: 3.1ms)"
          change="-0.2ms faster"
          trend="up"
          comparisonPeriod="within SLA boundary"
          icon="timer"
          colorScheme="blue"
          sparklineData={[2.1, 1.9, 1.7, 1.6, 1.5, 1.45]}
          progressPercent={14.5}
        />

        <MetricCard
          title="Allocated Storage"
          value={`${db.sizeGb || 142.8}`}
          subValue="GB (28.5% capacity)"
          change="+1.2 GB / 24h"
          trend="neutral"
          comparisonPeriod="NVMe IOPS: 4,820"
          icon="hard_drive"
          colorScheme="purple"
          sparklineData={[138, 139, 140, 141, 142, 142.8]}
          progressPercent={28.5}
        />
      </div>

      {/* Underlying Server Host Relationship Card */}
      <div className="p-4 rounded-xl bg-theme-card border border-theme-border shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/10 border border-blue-500/20 text-blue-500 flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-[22px]">dns</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-theme-muted uppercase font-bold tracking-wider">
                Underlying Server Node (Host Relationship)
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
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
        </div>

        <div className="flex items-center gap-6 text-xs font-mono">
          <div>
            <span className="text-theme-muted block text-[10px] font-sans">Host CPU</span>
            <strong className="text-theme-text">{associatedServer.cpuUsagePercent}%</strong>
          </div>
          <div>
            <span className="text-theme-muted block text-[10px] font-sans">Host RAM</span>
            <strong className="text-theme-text">{associatedServer.ramUsagePercent}% ({associatedServer.totalMemoryGb} GB)</strong>
          </div>
          <div>
            <span className="text-theme-muted block text-[10px] font-sans">Agent Heartbeat</span>
            <strong className="text-emerald-500">{associatedServer.lastHeartbeat}</strong>
          </div>
        </div>
      </div>

      {/* Telemetry Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart 1: QPS Throughput & Latency Dual-Axis Area */}
        <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card lg:col-span-2 flex flex-col justify-between">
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
        </div>

        {/* Chart 2: Connection Pool Allocation Donut */}
        <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-theme-text">Session Pool States</h3>
            <p className="text-xs text-theme-muted mt-0.5">Active connections against waiting and idle states</p>
          </div>

          <div className="h-48 flex items-center justify-center my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={connectionBreakdown} cx="50%" cy="50%" innerRadius={48} outerRadius={72} paddingAngle={4} dataKey="value">
                  {connectionBreakdown.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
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

          <div className="space-y-1.5 pt-3 border-t border-theme-border text-xs">
            {connectionBreakdown.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-theme-muted text-[11px]">{item.name}</span>
                </div>
                <strong className="text-theme-text font-mono">{item.value}</strong>
              </div>
            ))}
          </div>
        </div>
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
            <div className="space-y-3">
              <div className="flex items-center justify-between text-theme-muted">
                <span>Recent slow queries captured exceeding 500ms execution budget:</span>
                <span className="text-rose-500 font-bold">2 active warnings</span>
              </div>
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-theme-border text-theme-muted text-[11px] uppercase">
                      <th className="py-2 px-3">Digest / Statement</th>
                      <th className="py-2 px-3 text-right">Duration</th>
                      <th className="py-2 px-3 text-right">Rows Examined</th>
                      <th className="py-2 px-3">Client IP</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-theme-border/60">
                    <tr className="hover:bg-theme-base/50">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-theme-text">
                        SELECT o.*, u.email FROM orders o JOIN users u ON o.user_id = u.id WHERE o.status = 'COMPLETED'
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-rose-500 tabular-nums">1,420 ms</td>
                      <td className="py-2.5 px-3 text-right text-theme-muted font-mono">1,842,900</td>
                      <td className="py-2.5 px-3 text-theme-muted font-mono">10.142.18.94</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => addToast('Index Advisor', 'CREATE INDEX idx_orders_status ON orders(status, user_id);', 'info')}
                          className="px-2 py-1 rounded bg-blue-500/10 text-blue-500 font-bold hover:bg-blue-500/20"
                        >
                          EXPLAIN
                        </button>
                      </td>
                    </tr>
                    <tr className="hover:bg-theme-base/50">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-theme-text">
                        UPDATE inventory_stocks SET reserved_count = reserved_count + 1 WHERE sku = 'SKU-980'
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-amber-500 tabular-nums">820 ms</td>
                      <td className="py-2.5 px-3 text-right text-theme-muted font-mono">42,000</td>
                      <td className="py-2.5 px-3 text-theme-muted font-mono">10.142.22.104</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => addToast('Lock Analysis', 'Row lock wait timeout approaching threshold.', 'warning')}
                          className="px-2 py-1 rounded bg-blue-500/10 text-blue-500 font-bold hover:bg-blue-500/20"
                        >
                          EXPLAIN
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'locks' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">verified</span>
                <span>Zero deadlock graphs detected in the last 24 hours. Row-level lock contention is healthy (&lt;0.4%).</span>
              </div>
            </div>
          )}

          {activeTab === 'tablespace' && (
            <div className="space-y-3">
              <span className="font-semibold text-theme-text block">Top Tables by Physical Storage Footprint:</span>
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-theme-border text-theme-muted text-[11px] uppercase">
                      <th className="py-2 px-3">Table Name</th>
                      <th className="py-2 px-3 text-right">Data Size</th>
                      <th className="py-2 px-3 text-right">Estimated Rows</th>
                      <th className="py-2 px-3 text-right">Read Ratio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-theme-border/60">
                    {topTables.map((t) => (
                      <tr key={t.table} className="hover:bg-theme-base/50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-theme-text">{t.table}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-theme-text">{(t.sizeMb / 1024).toFixed(1)} GB</td>
                        <td className="py-2.5 px-3 text-right text-theme-muted font-mono">{t.rows}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-500 font-bold">{t.readPct}% read</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'events' && (
            <div className="space-y-3">
              <div className="divide-y divide-theme-border/60">
                <div className="py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="font-semibold text-theme-text">Scheduled Daily Snapshot Completed</span>
                    <span className="text-[10px] text-theme-muted">• Retention: 90 days</span>
                  </div>
                  <span className="text-theme-muted text-[11px]">10 mins ago</span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    <span className="font-semibold text-theme-text">Connection Pool Re-balanced</span>
                    <span className="text-[10px] text-theme-muted">• Max connections checked</span>
                  </div>
                  <span className="text-theme-muted text-[11px]">45 mins ago</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in select-none">
          <div className="bg-theme-card border border-rose-500/30 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-500">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">warning</span>
              </div>
              <div>
                <h3 className="font-bold text-sm text-theme-text">Remove Database Instance</h3>
                <span className="text-xs text-theme-muted">Destructive Action</span>
              </div>
            </div>

            <p className="text-xs text-theme-muted leading-relaxed">
              Are you sure you want to stop telemetry monitoring for <strong className="text-theme-text">{db.name}</strong>? Historical metrics will be detached and stored according to your cold retention policy.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3.5 py-1.5 rounded-lg border border-theme-border text-xs font-semibold text-theme-muted hover:text-theme-text"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-xs"
              >
                Confirm Removal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Config Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in select-none">
          <div className="bg-theme-card border border-theme-border rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-sm text-theme-text">Edit Database Configuration</h3>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-theme-text mb-1">Display Alias</label>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-theme-text mb-1">Max Connection Pool Capacity</label>
                <input
                  type="number"
                  required
                  value={editMaxConnections}
                  onChange={(e) => setEditMaxConnections(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-theme-border text-xs font-semibold text-theme-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
