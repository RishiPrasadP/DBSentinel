import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { EmptyStateCard, ErrorStateBanner, SkeletonCardGrid } from '@/components/ui/EmptyStateCard';

interface SecurityFinding {
  id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  affectedDatabase: string;
  description: string;
  status: 'active' | 'remediated';
}

export const SecurityCenterPage: React.FC = () => {
  const [posture, setPosture] = useState<any>(null);
  const [findings, setFindings] = useState<SecurityFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [postureRes, eventsRes] = await Promise.all([
        apiClient.get<any>('/security/posture'),
        apiClient.get<any[]>('/security/events'),
      ]);
      setPosture(postureRes?.data || null);
      const rawEvents = Array.isArray(eventsRes?.data) ? eventsRes.data : [];
      setFindings(
        rawEvents.map((e, idx) => ({
          id: e.id || `SEC-${idx + 1}`,
          title: e.title || e.event_type || 'Security Event',
          severity: (['critical', 'high', 'medium', 'low'].includes((e.severity || '').toLowerCase())
            ? e.severity.toLowerCase()
            : 'medium') as SecurityFinding['severity'],
          category: e.category || 'Security Audit',
          affectedDatabase: e.target || e.database_name || 'Workspace',
          description: e.description || e.details || '',
          status: (e.status === 'resolved' || e.status === 'remediated'
            ? 'remediated'
            : 'active') as SecurityFinding['status'],
        }))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load security posture.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurity();
  }, [loadSecurity]);

  const handleRemediate = (id: string) => {
    setFindings((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status: 'remediated' } : f))
    );
  };

  const hasEvaluated = Boolean(posture && (posture.evaluated_databases ?? 0) > 0);
  const score = posture?.overall_score ?? posture?.security_score ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Database Security &amp; Threat Posture"
        subtitle="Exposure indicators, privilege escalations, unauthorized query bursts, and cipher compliance"
        badge={
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-theme-card text-theme-muted text-xs font-semibold border border-theme-border">
            <span className={`w-2 h-2 rounded-full ${hasEvaluated ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
            {hasEvaluated && score !== null
              ? `Security Score: ${score} / 100`
              : 'No Databases Evaluated'}
          </span>
        }
      />

      {error && <ErrorStateBanner message={error} onRetry={() => void loadSecurity()} />}

      {loading ? (
        <SkeletonCardGrid count={4} />
      ) : (
        <>
          {/* 4 Security Metric Bento Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
                  Evaluated Targets
                </span>
                <div className="w-8 h-8 rounded-lg bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-secondary">
                  <span className="material-symbols-outlined text-[18px]">shield</span>
                </div>
              </div>
              <div>
                <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">
                  {posture?.evaluated_databases ?? 0} DBs
                </span>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
                  <span className="text-outline">Security Score</span>
                  <span className="text-secondary font-semibold">
                    {score !== null ? `${score}/100` : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
                  Failed Logins (24h)
                </span>
                <div className="w-8 h-8 rounded-lg bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-secondary">
                  <span className="material-symbols-outlined text-[18px]">lock_clock</span>
                </div>
              </div>
              <div>
                <span className="font-metric-display text-2xl text-primary font-bold leading-none">
                  {hasEvaluated ? (posture?.failed_logins_24h ?? 0) : 0}
                </span>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
                  <span className="text-outline">Auth Window</span>
                  <span className="text-secondary font-semibold">Last 24h</span>
                </div>
              </div>
            </div>

            <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
                  Privileged Grants
                </span>
                <div className="w-8 h-8 rounded-lg bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-warning">
                  <span className="material-symbols-outlined text-[18px]">admin_panel_settings</span>
                </div>
              </div>
              <div>
                <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">
                  {hasEvaluated ? (posture?.privileged_accounts ?? 0) : 0} Accounts
                </span>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
                  <span className="text-outline">Audit Scope</span>
                  <span className="text-outline font-semibold">
                    {hasEvaluated ? 'Audited' : 'Pending'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
                  Active Findings
                </span>
                <div className="w-8 h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-healthy">
                  <span className="material-symbols-outlined text-[18px]">verified</span>
                </div>
              </div>
              <div>
                <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">
                  {findings.filter((f) => f.status === 'active').length} Open
                </span>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
                  <span className="text-outline">Security Feed</span>
                  <span className="text-healthy font-semibold">
                    {findings.length === 0 ? 'Clear' : `${findings.length} Events`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Security Findings & Triage Table */}
          <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-low/40">
              <div>
                <h2 className="font-headline-md text-sm font-bold text-on-surface">
                  Security Findings &amp; Threat Ingestion Feed
                </h2>
                <p className="font-body-sm text-[11px] text-on-surface-variant">
                  Security indicators detected across your monitored databases
                </p>
              </div>
              <span className="text-xs font-semibold text-secondary">
                {findings.filter((f) => f.status === 'active').length} Active Flags
              </span>
            </div>

            {findings.length === 0 ? (
              <div className="p-6">
                <EmptyStateCard
                  compact
                  icon="verified_user"
                  title="No Security Findings Recorded"
                  description="Register databases and collect security audit events to surface findings here."
                />
              </div>
            ) : (
              <div className="divide-y divide-outline-variant/20 text-xs">
                {findings.map((f) => (
                  <div
                    key={f.id}
                    className="p-4 hover:bg-surface-container-low/40 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={f.severity} size="sm" />
                        <span className="font-mono text-[10px] text-outline font-semibold">{f.id}</span>
                        <span className="font-title-sm text-xs font-bold text-on-surface">{f.title}</span>
                      </div>
                      <p className="text-on-surface-variant text-xs">{f.description}</p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-outline pt-1">
                        <span>Category: <strong className="text-on-surface">{f.category}</strong></span>
                        <span>Target: <code className="font-mono text-secondary">{f.affectedDatabase}</code></span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end md:self-center">
                      {f.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleRemediate(f.id)}
                          className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary font-semibold text-xs shadow-xs hover:bg-secondary-container transition-all"
                        >
                          Mark Remediated
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-healthy font-semibold text-xs">
                          <span className="material-symbols-outlined text-[16px]">check_circle</span>
                          Remediated
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
