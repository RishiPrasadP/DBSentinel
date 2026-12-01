import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { SchemaChangeEvent } from '@/types';
import { ModalLayout, ModalHeader, ModalFooter } from '@/components/ui';
import { EmptyStateCard, ErrorStateBanner, SkeletonCardGrid } from '@/components/ui/EmptyStateCard';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { formatTimestampLabel } from '@/utils/mappers';

export const SchemaChangesPage: React.FC = () => {
  const [changes, setChanges] = useState<SchemaChangeEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedChange, setSelectedChange] = useState<SchemaChangeEvent | null>(null);

  const loadSchemaChanges = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<any[]>('/security/audit-logs');
      const raw = Array.isArray(res?.data) ? res.data : [];
      const ddlLogs = raw
        .filter((l) => (l.category || '').toUpperCase() === 'DDL')
        .map((l, idx) => ({
          id: l.id || `ddl-${idx}`,
          timestamp: formatTimestampLabel(l.timestamp),
          database: l.database_name || l.database || 'Workspace',
          engine: (l.engine || 'PostgreSQL') as SchemaChangeEvent['engine'],
          changeType: (l.change_type || 'ALTER TABLE') as SchemaChangeEvent['changeType'],
          objectName: l.object_name || l.target || '—',
          actor: l.actor || 'System',
          clientIp: l.ip || l.ip_address || '—',
          riskLevel: (l.risk_level || 'low') as SchemaChangeEvent['riskLevel'],
          ddlBefore: l.ddl_before || '—',
          ddlAfter: l.action || l.ddl_after || '—',
        }));
      setChanges(ddlLogs);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load schema change logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchemaChanges();
  }, [loadSchemaChanges]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schema Change Auditor"
        subtitle="Automatic DDL tracking, index migrations, table modifications, and unified schema diffs"
      />

      {error && <ErrorStateBanner message={error} onRetry={() => void loadSchemaChanges()} />}

      {loading ? (
        <SkeletonCardGrid count={3} />
      ) : changes.length === 0 ? (
        <EmptyStateCard
          icon="schema"
          title="No Schema Changes Recorded"
          description="DDL alterations and schema migrations across your registered databases will appear here automatically when captured."
        />
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/40">
                  <th className="py-2.5 px-4">Event Timestamp</th>
                  <th className="py-2.5 px-4">Database</th>
                  <th className="py-2.5 px-4">Change Type</th>
                  <th className="py-2.5 px-4">Target Object</th>
                  <th className="py-2.5 px-4">Author / Identity</th>
                  <th className="py-2.5 px-4">Risk Rating</th>
                  <th className="py-2.5 px-4 text-right">DDL Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {changes.map((change) => (
                  <tr
                    key={change.id}
                    onClick={() => setSelectedChange(change)}
                    className="hover:bg-surface-container-low/50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 tabular-nums font-medium text-on-surface">
                      {change.timestamp}
                    </td>
                    <td className="py-3 px-4 font-bold text-on-surface">{change.database}</td>
                    <td className="py-3 px-4">
                      <span className="font-mono px-2 py-0.5 rounded bg-surface-container text-secondary font-semibold text-[11px]">
                        {change.changeType}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-on-surface-variant">
                      {change.objectName}
                    </td>
                    <td className="py-3 px-4 text-outline">{change.actor}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          change.riskLevel === 'high'
                            ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-400'
                            : change.riskLevel === 'medium'
                            ? 'bg-amber-500/12 border-amber-500/30 text-amber-700 dark:text-amber-400'
                            : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {change.riskLevel.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        className="px-2.5 py-1 rounded bg-surface-container-low hover:bg-surface-container text-secondary font-semibold text-[11px]"
                      >
                        View Diff
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DDL Diff Modal */}
      <ModalLayout
        isOpen={Boolean(selectedChange)}
        onClose={() => setSelectedChange(null)}
        maxWidthClass="max-w-2xl"
        ariaLabel="Schema DDL Diff"
      >
        <ModalHeader
          title={`Schema DDL Diff: ${selectedChange?.objectName || ''}`}
          subtitle={
            selectedChange
              ? `${selectedChange.database} • Author: ${selectedChange.actor}`
              : ''
          }
          icon="schema"
          onClose={() => setSelectedChange(null)}
        />
        {selectedChange && (
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto text-xs">
            <div>
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block mb-1.5">
                New DDL Applied
              </span>
              <pre className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-mono text-xs rounded-xl overflow-x-auto leading-relaxed">
                {selectedChange.ddlAfter}
              </pre>
            </div>

            <div>
              <span className="text-[11px] font-bold text-theme-muted uppercase tracking-wider block mb-1.5">
                Previous Definition
              </span>
              <pre className="p-3.5 bg-theme-base border border-theme-border text-theme-muted font-mono text-xs rounded-xl overflow-x-auto leading-relaxed">
                {selectedChange.ddlBefore}
              </pre>
            </div>
          </div>
        )}
        <ModalFooter
          rightContent={
            <button
              type="button"
              onClick={() => setSelectedChange(null)}
              className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-xs font-semibold text-theme-text"
            >
              Close
            </button>
          }
        />
      </ModalLayout>
    </div>
  );
};
