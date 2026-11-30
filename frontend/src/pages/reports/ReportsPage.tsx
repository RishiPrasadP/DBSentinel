import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

interface ReportTemplate {
  id: string;
  title: string;
  category: 'SLA' | 'Security' | 'Performance' | 'Audit';
  description: string;
  format: 'PDF' | 'CSV' | 'Both';
  lastGenerated: string;
}

const reportTemplates: ReportTemplate[] = [
  {
    id: 'rep-01',
    title: 'Monthly High Availability & Fleet SLA Audit',
    category: 'SLA',
    description: 'Calculates uptime SLA (99.98%), node failover incidents, and downtime impact across all 48 servers.',
    format: 'Both',
    lastGenerated: 'Today, 06:00 UTC',
  },
  {
    id: 'rep-02',
    title: 'SOC2 Database Access & Security Posture Report',
    category: 'Security',
    description: 'Compliance verification of database user roles, failed authentication attempts, and network isolation.',
    format: 'PDF',
    lastGenerated: 'Yesterday',
  },
  {
    id: 'rep-03',
    title: 'P95 / P99 Latency & Query Performance Benchmark',
    category: 'Performance',
    description: 'Detailed analysis of slowest query digests, table sequential scan costs, and optimizer index recommendations.',
    format: 'Both',
    lastGenerated: '3 days ago',
  },
  {
    id: 'rep-04',
    title: 'Audit Trail & DDL Schema Alteration Log',
    category: 'Audit',
    description: 'Complete chronological history of CREATE, ALTER, and DROP statements executed against production tables.',
    format: 'CSV',
    lastGenerated: 'Nov 28, 2026',
  },
];

const availabilityTrends = [
  { month: 'Jun', uptime: 99.99 },
  { month: 'Jul', uptime: 99.95 },
  { month: 'Aug', uptime: 99.98 },
  { month: 'Sep', uptime: 99.97 },
  { month: 'Oct', uptime: 99.99 },
  { month: 'Nov', uptime: 99.98 },
];

export const ReportsPage: React.FC = () => {
  const { colors } = useTheme();
  const { addToast } = useToast();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [dateRange, setDateRange] = useState<string>('Last 30 Days');
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  const filteredReports = reportTemplates.filter((r) => {
    if (selectedCategory !== 'All' && r.category !== selectedCategory) return false;
    return true;
  });

  const handleExport = (rep: ReportTemplate, type: 'PDF' | 'CSV') => {
    setGeneratingId(rep.id + type);
    setTimeout(() => {
      setGeneratingId(null);
      if (type === 'CSV') {
        const csvContent = `Report,Category,GeneratedDate,Scope\n"${rep.title}","${rep.category}","${new Date().toISOString()}","Production Clusters"`;
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${rep.title.toLowerCase().replace(/\s+/g, '_')}.csv`;
        a.click();
        addToast('CSV Export Ready', `Downloaded audit file: ${rep.title}.csv`, 'success');
      } else {
        addToast('PDF Report Generated', `Compiled executive compliance dossier: ${rep.title}.pdf`, 'success');
      }
    }, 800);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive &amp; Compliance Reports"
        subtitle="Automated audit generation for SLA uptime, security compliance, performance regressions, and database activity"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-secondary font-label-xs text-xs font-semibold">
            Automated Daily &amp; Monthly Dispatch
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <select
              aria-label="Date Range Filter"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-1.5 text-xs text-on-surface"
            >
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="Last 30 Days">Last 30 Days</option>
              <option value="Current Quarter">Current Quarter (Q4 2026)</option>
              <option value="Year to Date">Year to Date (2026)</option>
            </select>
          </div>
        }
      />

      {/* Fleet Availability Chart Card */}
      <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-headline-md text-sm font-bold text-on-surface">
              Historical Fleet Availability (SLA Compliance)
            </h2>
            <p className="font-body-sm text-xs text-on-surface-variant">
              Monthly uptime percentage across all production database server nodes
            </p>
          </div>
          <div className="flex items-center gap-3 font-label-xs text-xs">
            <span className="text-secondary font-bold">Target SLA: 99.95%</span>
            <span className="text-healthy font-semibold">Current SLA: 99.98%</span>
          </div>
        </div>

        <div className="h-48 mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={availabilityTrends}>
              <XAxis dataKey="month" stroke={colors.textMuted} fontSize={11} />
              <YAxis stroke={colors.textMuted} fontSize={11} domain={[99.8, 100]} unit="%" />
              <Tooltip
                formatter={(val) => [`${val}%`, 'Uptime']}
                contentStyle={{
                  backgroundColor: colors.tooltipBg,
                  borderColor: colors.tooltipBorder,
                  borderRadius: '8px',
                  color: colors.textPrimary,
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="uptime" fill="#2563EB" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 text-xs">
        {['All', 'SLA', 'Security', 'Performance', 'Audit'].map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              selectedCategory === cat
                ? 'bg-secondary text-on-secondary shadow-xs'
                : 'bg-surface-container-lowest border border-outline-variant/40 text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Report Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredReports.map((rep) => (
          <div
            key={rep.id}
            className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="px-2 py-0.5 rounded bg-surface-container text-secondary font-label-xs text-[10px] font-bold uppercase tracking-wider">
                  {rep.category} Report
                </span>
                <span className="font-label-xs text-[11px] text-outline">
                  Last generated: {rep.lastGenerated}
                </span>
              </div>

              <h3 className="font-headline-md text-sm font-bold text-on-surface">
                {rep.title}
              </h3>
              <p className="font-body-sm text-xs text-on-surface-variant mt-1 leading-relaxed">
                {rep.description}
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-outline-variant/20 flex items-center justify-between">
              <span className="font-label-xs text-[11px] text-outline">
                Coverage: {dateRange}
              </span>

              <div className="flex items-center gap-2">
                {(rep.format === 'PDF' || rep.format === 'Both') && (
                  <button
                    type="button"
                    disabled={generatingId === rep.id + 'PDF'}
                    onClick={() => handleExport(rep, 'PDF')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant/50 hover:bg-surface-container-low text-xs font-semibold text-on-surface transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px] text-error">picture_as_pdf</span>
                    <span>{generatingId === rep.id + 'PDF' ? 'Building...' : 'PDF'}</span>
                  </button>
                )}
                {(rep.format === 'CSV' || rep.format === 'Both') && (
                  <button
                    type="button"
                    disabled={generatingId === rep.id + 'CSV'}
                    onClick={() => handleExport(rep, 'CSV')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-secondary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">download</span>
                    <span>{generatingId === rep.id + 'CSV' ? 'Exporting...' : 'CSV'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
