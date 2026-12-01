import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { MetricCard } from '@/components/common/MetricCard';
import { ConnectionStackedChart } from '@/components/charts/ConnectionStackedChart';
import { QueryHeatmap } from '@/components/charts/QueryHeatmap';
import { DatabaseTimeline } from '@/components/charts/DatabaseTimeline';
import { AddDatabaseWizard } from '@/components/wizards/AddDatabaseWizard';
import { mockServers, mockAlerts } from '@/services/mock/mockData';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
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

const engineData = [
  { name: 'PostgreSQL', value: 54, count: 99, color: '#3B82F6' },
  { name: 'MySQL', value: 28, count: 52, color: '#0EA5E9' },
  { name: 'MongoDB', value: 12, count: 22, color: '#10B981' },
  { name: 'SQL Server', value: 6, count: 11, color: '#F59E0B' },
];

const timeRangeOptions = ['15m', '1h', '6h', '24h', '7d'];

const performanceProfiles: Record<string, Array<{ time: string; throughput: number; latency: number; cpu: number; memory: number }>> = {
  '15m': [
    { time: '19:15', throughput: 3420, latency: 1.1, cpu: 38, memory: 64 },
    { time: '19:18', throughput: 3890, latency: 1.3, cpu: 42, memory: 65 },
    { time: '19:21', throughput: 4120, latency: 1.6, cpu: 46, memory: 66 },
    { time: '19:24', throughput: 4680, latency: 1.8, cpu: 51, memory: 68 },
    { time: '19:27', throughput: 4320, latency: 1.4, cpu: 44, memory: 67 },
    { time: '19:30', throughput: 4890, latency: 1.4, cpu: 43, memory: 68 },
  ],
  '1h': [
    { time: '18:30', throughput: 3100, latency: 1.2, cpu: 35, memory: 62 },
    { time: '18:45', throughput: 3600, latency: 1.4, cpu: 39, memory: 64 },
    { time: '19:00', throughput: 4200, latency: 1.7, cpu: 45, memory: 66 },
    { time: '19:15', throughput: 4700, latency: 1.5, cpu: 43, memory: 67 },
    { time: '19:30', throughput: 4890, latency: 1.4, cpu: 43, memory: 68 },
  ],
  '6h': [
    { time: '14:00', throughput: 2800, latency: 1.0, cpu: 30, memory: 60 },
    { time: '16:00', throughput: 3900, latency: 1.5, cpu: 42, memory: 65 },
    { time: '18:00', throughput: 4800, latency: 1.9, cpu: 52, memory: 70 },
    { time: '19:30', throughput: 4890, latency: 1.4, cpu: 43, memory: 68 },
  ],
  '24h': [
    { time: '00:00', throughput: 1900, latency: 0.9, cpu: 22, memory: 58 },
    { time: '06:00', throughput: 2400, latency: 1.1, cpu: 28, memory: 59 },
    { time: '12:00', throughput: 4900, latency: 1.8, cpu: 54, memory: 69 },
    { time: '18:00', throughput: 4700, latency: 1.5, cpu: 47, memory: 68 },
    { time: '19:30', throughput: 4890, latency: 1.4, cpu: 43, memory: 68 },
  ],
  '7d': [
    { time: 'Mon', throughput: 4200, latency: 1.4, cpu: 41, memory: 65 },
    { time: 'Tue', throughput: 4600, latency: 1.5, cpu: 44, memory: 67 },
    { time: 'Wed', throughput: 5100, latency: 1.8, cpu: 52, memory: 70 },
    { time: 'Thu', throughput: 4900, latency: 1.6, cpu: 48, memory: 69 },
    { time: 'Fri', throughput: 5300, latency: 2.1, cpu: 56, memory: 72 },
    { time: 'Sat', throughput: 3100, latency: 1.1, cpu: 32, memory: 61 },
    { time: 'Sun', throughput: 2900, latency: 1.0, cpu: 29, memory: 60 },
  ],
};

export const DashboardPage: React.FC = () => {
  const { colors } = useTheme();
  const { addToast } = useToast();
  const [selectedRange, setSelectedRange] = useState<string>('1h');
  const [serverSearch, setServerSearch] = useState<string>('');
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [wizardOpen, setWizardOpen] = useState<boolean>(false);

  const activePerfData = performanceProfiles[selectedRange] || performanceProfiles['1h'];

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      addToast('Fleet Telemetry Refreshed', 'Synced latest metrics across 184 database instances.', 'success');
    }, 600);
  };

  const filteredServers = mockServers.filter((srv) =>
    srv.hostname.toLowerCase().includes(serverSearch.toLowerCase()) ||
    srv.ipAddress.toLowerCase().includes(serverSearch.toLowerCase()) ||
    srv.region.toLowerCase().includes(serverSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Fleet Overview"
        subtitle="Global database cluster telemetry, node availability, and engine distributions"
        badge={
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]"></span>
            Fleet Operational (99.98% HA)
          </span>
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
        onSuccess={() => {}}
      />

      {/* 8 Complete KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Total Database Instances */}
        <MetricCard
          title="Total DB Instances"
          value="184"
          subValue="4 Engines"
          change="+6 this month"
          trend="up"
          comparisonPeriod="vs last month"
          icon="database"
          sparklineData={[168, 170, 172, 175, 178, 180, 182, 184]}
          status="normal"
          colorScheme="blue"
          progressPercent={92}
        />

        {/* 2. Healthy Instances */}
        <MetricCard
          title="Healthy Instances"
          value="179"
          subValue="97.3% fleet ratio"
          change="+1 recovered"
          trend="up"
          comparisonPeriod="vs yesterday"
          icon="check_circle"
          sparklineData={[174, 175, 177, 176, 178, 178, 179, 179]}
          status="optimal"
          colorScheme="green"
          progressPercent={97.3}
        />

        {/* 3. Critical Instances */}
        <MetricCard
          title="Critical Instances"
          value="2"
          subValue="Requires triage"
          change="-1 resolved"
          trend="down"
          comparisonPeriod="vs 24h ago"
          icon="error"
          sparklineData={[5, 4, 4, 3, 3, 2, 3, 2]}
          status="critical"
          colorScheme="red"
          progressPercent={25}
        />

        {/* 4. Active Connections */}
        <MetricCard
          title="Active Connections"
          value="14,290"
          subValue="/ 20,000 max"
          change="+4.2% spike"
          trend="up"
          comparisonPeriod="vs last hour"
          icon="hub"
          sparklineData={[11200, 12400, 13100, 12800, 13900, 14290]}
          status="warning"
          colorScheme="amber"
          progressPercent={71.4}
        />

        {/* 5. Average Query Latency */}
        <MetricCard
          title="Avg Query Latency"
          value="1.42"
          subValue="ms (P95: 2.8ms)"
          change="-12% faster"
          trend="up"
          comparisonPeriod="vs last 24h"
          icon="speed"
          sparklineData={[2.1, 1.9, 1.8, 1.6, 1.5, 1.45, 1.42]}
          status="optimal"
          colorScheme="blue"
          progressPercent={14.2}
        />

        {/* 6. Database CPU Utilization */}
        <MetricCard
          title="Database CPU"
          value="42.8%"
          subValue="Peak: 67.4%"
          change="+3.1% normal load"
          trend="neutral"
          comparisonPeriod="vs last 4h"
          icon="memory"
          sparklineData={[34, 38, 42, 45, 41, 40, 42.8]}
          status="normal"
          colorScheme="purple"
          progressPercent={42.8}
        />

        {/* 7. Memory Consumption */}
        <MetricCard
          title="Memory Consumption"
          value="68.2%"
          subValue="128.4 GB / 188 GB"
          change="+1.8% cache fill"
          trend="neutral"
          comparisonPeriod="vs last 24h"
          icon="memory_alt"
          sparklineData={[62, 63, 65, 66, 67, 68.2]}
          status="warning"
          colorScheme="amber"
          progressPercent={68.2}
        />

        {/* 8. Storage Utilization */}
        <MetricCard
          title="Storage Utilization"
          value="74.5%"
          subValue="14.8 TB / 20.0 TB"
          change="+0.4 TB written"
          trend="up"
          comparisonPeriod="vs last 7d"
          icon="hard_drive"
          sparklineData={[71, 72, 72.8, 73.4, 74.0, 74.5]}
          status="normal"
          colorScheme="blue"
          progressPercent={74.5}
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
                  Fleet Throughput & Latency Dynamics
                </h3>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                  Live Stream
                </span>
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

          <div className="h-64 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activePerfData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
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

          <div className="flex items-center justify-between pt-3 border-t border-theme-border text-xs text-theme-muted">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              SLA Bound: &lt; 5.0ms (Current 100% compliant)
            </span>
            <span className="tabular-nums font-mono">Max QPS: 5,420</span>
          </div>
        </div>

        {/* Database Engine Distribution */}
        <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-theme-text">
                Database Engine Mix
              </h3>
              <span className="text-xs text-theme-muted">184 Total</span>
            </div>
            <p className="text-xs text-theme-muted mt-0.5">
              Multi-engine topology breakdown across fleet
            </p>
          </div>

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
        </div>
      </div>

      {/* Row 3: Connection Trends & Query Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stacked Connection Lifecycle Chart */}
        <ConnectionStackedChart />

        {/* 24x7 Query Activity Heatmap */}
        <QueryHeatmap />
      </div>

      {/* Row 4: Fleet Server Table & Cluster Event Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cluster Server Fleet Table (2 cols) */}
        <div className="bg-theme-card p-5 rounded-xl border border-theme-border shadow-card lg:col-span-2 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-theme-text">
                  Server Fleet & Node Health
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  {filteredServers.length} Active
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
                  <th className="py-2.5 px-3 text-right">Health</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-border/60">
                {filteredServers.map((srv) => (
                  <tr key={srv.id} className="hover:bg-theme-base/60 transition-colors group">
                    <td className="py-3 px-3 font-medium text-theme-text">
                      <div className="font-semibold">{srv.hostname}</div>
                      <span className="font-mono text-[11px] text-theme-muted">
                        {srv.ipAddress}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-theme-muted">{srv.region}</td>
                    <td className="py-3 px-3">
                      <span className="flex items-center gap-1.5 text-emerald-500 font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        {srv.agentVersion}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="w-24">
                        <div className="flex justify-between text-[11px] mb-1 font-mono text-theme-text">
                          <span>{srv.cpuUsagePercent}%</span>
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
                    </td>
                    <td className="py-3 px-3 text-theme-muted tabular-nums">
                      {srv.ramUsagePercent}% ({srv.totalMemoryGb} GB)
                    </td>
                    <td className="py-3 px-3 text-theme-text font-semibold">
                      {srv.databaseCount} instances
                    </td>
                    <td className="py-3 px-3 text-right">
                      <StatusBadge status={srv.health} />
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          addToast(
                            `Diagnostics Run: ${srv.hostname}`,
                            'All metrics healthy, I/O latency < 0.8ms.',
                            'success'
                          )
                        }
                        className="p-1 rounded text-theme-muted hover:text-blue-500 hover:bg-theme-base border border-transparent hover:border-theme-border transition-all"
                        title="Run Diagnostics"
                      >
                        <span className="material-symbols-outlined text-[16px]">troubleshoot</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Database Timeline Component (1 col) */}
        <DatabaseTimeline />
      </div>
    </div>
  );
};
