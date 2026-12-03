import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { formatTimestampLabel } from '@/utils/mappers';
import { EmptyStateCard, ErrorStateBanner, SkeletonCardGrid } from '@/components/ui/EmptyStateCard';

interface AuditLog {
  id: string;
  timestamp: string;
  actor: string;
  ip: string;
  database: string;
  category: string;
  action: string;
  result: string;
}

export const ActivityLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<any[]>('/security/audit-logs');
      const raw = Array.isArray(res?.data) ? res.data : [];
      setLogs(
        raw.map((l, idx) => ({
          id: l.id || `log-${idx}`,
          timestamp: formatTimestampLabel(l.timestamp),
          actor: l.actor || l.user_email || 'System',
          ip: l.ip || l.ip_address || '—',
          database: l.database_name || l.database || l.target_name || 'Workspace',
          category: (l.category || 'EVENT').toUpperCase(),
          action: l.action || l.description || '—',
          result: (l.result || 'SUCCESS').toUpperCase(),
        }))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load activity logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const exportCsv = () => {
    const headers = 'ID,Timestamp,Actor,IP,Database,Category,Action,Result\n';
    const rows = logs
      .map(
        (l) =>
          `"${l.id}","${l.timestamp}","${l.actor}","${l.ip}","${l.database}","${l.category}","${l.action}","${l.result}"`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dbsentinel_activity_logs_${Date.now()}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity &amp; Audit Logs"
        subtitle="Database transaction access logs, authentication events, and administrative actions"
        actions={
          logs.length > 0 ? (
            <button
              type="button"
              onClick={exportCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/40 hover:bg-surface-container-low text-xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              Export CSV
            </button>
          ) : undefined
        }
      />

      {error && <ErrorStateBanner message={error} onRetry={() => void loadLogs()} />}

      {loading ? (
        <SkeletonCardGrid count={3} />
      ) : logs.length === 0 ? (
        <EmptyStateCard
          icon="receipt_long"
          title="No Activity Logs Recorded"
          description="Audit events will appear here when you register infrastructure, run inspections, or capture database audit trails."
        />
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/40">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">IP Address</th>
                  <th className="py-2.5 px-4">Target</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Action Summary</th>
                  <th className="py-2.5 px-4 text-right">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-container-low/50 transition-colors">
                    <td className="py-3 px-4 tabular-nums font-mono text-[11px] text-on-surface">
                      {log.timestamp}
                    </td>
                    <td className="py-3 px-4 font-semibold text-on-surface">{log.actor}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-outline">{log.ip}</td>
                    <td className="py-3 px-4 text-on-surface font-medium">{log.database}</td>
                    <td className="py-3 px-4">
                      <span className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-semibold text-secondary">
                        {log.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-on-surface max-w-xs truncate">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          log.result === 'SUCCESS'
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {log.result}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
