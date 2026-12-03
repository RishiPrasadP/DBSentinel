import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useToast } from '@/context/ToastContext';
import { FormSelect } from '@/components/ui';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { formatTimestampLabel } from '@/utils/mappers';
import { EmptyStateCard, ErrorStateBanner, SkeletonCardGrid } from '@/components/ui/EmptyStateCard';

interface WorkspaceReport {
  id: string;
  title: string;
  category: string;
  description: string;
  format: 'PDF' | 'CSV' | 'Both';
  lastGenerated: string;
  summary?: Record<string, any>;
}

export const ReportsPage: React.FC = () => {
  const { addToast } = useToast();
  const [reports, setReports] = useState<WorkspaceReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [dateRange, setDateRange] = useState<string>('Last 30 Days');
  const [generating, setGenerating] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<any[]>('/reports');
      const raw = Array.isArray(res?.data) ? res.data : [];
      setReports(
        raw.map((r, idx) => ({
          id: r.id || r._id || `rep-${idx}`,
          title: r.title || r.name || `${r.category || 'Workspace'} Report`,
          category: r.category || 'Audit',
          description: r.description || r.summary_text || 'Generated workspace audit report.',
          format: (r.format || 'CSV') as WorkspaceReport['format'],
          lastGenerated: formatTimestampLabel(r.created_at || r.generated_at),
          summary: r.summary,
        }))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleGenerateReport = async () => {
    setGenerating(true);
    try {
      const category = selectedCategory === 'All' ? 'SLA' : selectedCategory;
      await apiClient.post('/reports/generate', {
        title: `${category} Workspace Snapshot (${dateRange})`,
        category,
        date_range: dateRange,
      });
      addToast('Report Generated', 'Compiled workspace report from your registered infrastructure.', 'success');
      await loadReports();
    } catch (err) {
      addToast('Generation Failed', err instanceof ApiError ? err.detail : 'Unable to generate report.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const filteredReports = reports.filter((r) => {
    if (selectedCategory !== 'All' && r.category.toLowerCase() !== selectedCategory.toLowerCase()) {
      return false;
    }
    return true;
  });

  const handleExportCsv = (rep: WorkspaceReport) => {
    const csvContent = `Report,Category,GeneratedDate,Scope\n"${rep.title}","${rep.category}","${rep.lastGenerated}","User Workspace"`;
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rep.title.toLowerCase().replace(/\s+/g, '_')}.csv`;
    a.click();
    addToast('CSV Export Ready', `Downloaded file: ${rep.title}.csv`, 'success');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive &amp; Compliance Reports"
        subtitle="Workspace audit generation for registered servers, databases, security posture, and incident activity"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-secondary font-label-xs text-xs font-semibold">
            {reports.length} {reports.length === 1 ? 'Report' : 'Reports'}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <div className="w-48">
              <FormSelect
                compact
                ariaLabel="Date Range Filter"
                value={dateRange}
                onChange={setDateRange}
                options={[
                  { value: 'Last 7 Days', label: 'Last 7 Days' },
                  { value: 'Last 30 Days', label: 'Last 30 Days' },
                  { value: 'Current Quarter', label: 'Current Quarter' },
                  { value: 'Year to Date', label: 'Year to Date' },
                ]}
              />
            </div>
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateReport}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <span className={`material-symbols-outlined text-[16px] ${generating ? 'animate-spin' : ''}`}>
                {generating ? 'refresh' : 'add_chart'}
              </span>
              <span>{generating ? 'Generating...' : 'Generate Report'}</span>
            </button>
          </div>
        }
      />

      {error && <ErrorStateBanner message={error} onRetry={() => void loadReports()} />}

      {/* Availability Summary Card */}
      <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-headline-md text-sm font-bold text-on-surface">
              Workspace Availability &amp; Compliance Overview
            </h2>
            <p className="font-body-sm text-xs text-on-surface-variant">
              Calculated from real telemetry and incident logs across your registered servers and databases
            </p>
          </div>
        </div>

        <EmptyStateCard
          compact
          icon="analytics"
          title="No Historical SLA Series Yet"
          description="SLA availability trends will plot here once connected nodes collect historical uptime samples."
        />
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

      {loading ? (
        <SkeletonCardGrid count={2} />
      ) : filteredReports.length === 0 ? (
        <EmptyStateCard
          icon="description"
          title="No Reports Generated Yet"
          description="Generate an audit or compliance report to capture a snapshot of your current workspace infrastructure."
          primaryAction={{
            label: 'Generate Report',
            icon: 'add_chart',
            onClick: handleGenerateReport,
          }}
        />
      ) : (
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
                    Generated: {rep.lastGenerated}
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
                  <button
                    type="button"
                    onClick={() => handleExportCsv(rep)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-secondary transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">download</span>
                    <span>CSV</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
