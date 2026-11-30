import React, { useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { mockAlerts } from '@/services/mock/mockData';
import { AlertItem } from '@/types';
import { useToast } from '@/context/ToastContext';

export const AlertsPage: React.FC = () => {
  const { addToast } = useToast();
  const [alerts, setAlerts] = useState<AlertItem[]>(mockAlerts);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'acknowledged' | 'resolved'>('all');
  const [selectedAlert, setSelectedAlert] = useState<AlertItem | null>(mockAlerts[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showConfigModal, setShowConfigModal] = useState(false);

  const filtered = alerts.filter((a) => {
    if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      return (
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.server.toLowerCase().includes(q) ||
        (a.database && a.database.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleUpdateStatus = (id: string, newStatus: 'acknowledged' | 'resolved') => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
    );
    if (selectedAlert?.id === id) {
      setSelectedAlert({ ...selectedAlert, status: newStatus });
    }
    addToast('Incident Status Updated', `Alert ${id} marked as ${newStatus}.`, 'success');
  };

  const criticalCount = alerts.filter((a) => a.severity === 'critical' && a.status !== 'resolved').length;
  const highCount = alerts.filter((a) => a.severity === 'high' && a.status !== 'resolved').length;
  const mediumCount = alerts.filter((a) => a.severity === 'medium' && a.status !== 'resolved').length;
  const resolvedCount = alerts.filter((a) => a.status === 'resolved').length;

  return (
    <div className="space-y-6">
      {/* Header & Meta Bar matching Stitch design */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container text-primary font-label-xs text-[11px] uppercase tracking-wider font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
              Operational Resilience • Incident Dispatch
            </span>
            <span className="text-outline text-xs">•</span>
            <span className="text-outline text-xs flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">sync</span>
              Stream Active (2s interval)
            </span>
          </div>
          <h1 className="font-headline-xl text-2xl lg:text-3xl text-primary font-bold tracking-tight">
            Alerts Center
          </h1>
          <p className="font-body-md text-xs text-on-surface-variant max-w-3xl mt-0.5">
            Centralized alert ingestion, triage workflows, automated remediation triggers, and forensic incident investigation across active database clusters.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => addToast('Alert Notifications Muted', 'Audio and desktop alerts muted for 1 hour.', 'info')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface font-title-sm text-xs hover:bg-surface-container-low transition-colors shadow-xs"
          >
            <span className="material-symbols-outlined text-[16px] text-outline">notifications_off</span>
            <span>Mute</span>
          </button>
          <button
            type="button"
            onClick={() => setShowConfigModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-on-surface font-title-sm text-xs hover:bg-surface-container-low transition-colors shadow-xs"
          >
            <span className="material-symbols-outlined text-[16px] text-secondary">tune</span>
            <span>Configure Rules</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const newAlert: AlertItem = {
                id: `alt-${Date.now().toString().slice(-3)}`,
                title: 'Manual DBA Escalation: Check Deadlock Spike',
                description: 'Administrator opened incident for lock wait analysis on customer_billing_db.',
                severity: 'high',
                status: 'active',
                server: 'prod-aurora-primary-01',
                database: 'customer_billing_db',
                engine: 'PostgreSQL',
                eventType: 'Manual Ticket',
                timestamp: 'Just now',
                assignedTo: 'Dr. Sarah Jenkins',
                recommendedAction: 'Inspect pg_stat_activity for blocked queries.',
              };
              setAlerts([newAlert, ...alerts]);
              setSelectedAlert(newAlert);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-secondary text-on-secondary font-title-sm text-xs hover:bg-secondary-container transition-all shadow-xs font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Create Incident Ticket</span>
          </button>
        </div>
      </div>

      {/* KPI Severity Bento Cards (4 Cards Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Critical P1 */}
        <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-5 border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              Critical (P1)
            </span>
            <span className="w-8 h-8 rounded-lg bg-error-container text-error flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">error</span>
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-metric-display text-2xl text-on-surface font-bold">{criticalCount}</span>
              <span className="font-title-sm text-xs text-error font-semibold">Active Incidents</span>
            </div>
            <p className="font-label-xs text-[11px] text-on-surface-variant flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-error animate-ping"></span>
              Requires immediate triage • PagerDuty active
            </p>
          </div>
        </div>

        {/* High P2 */}
        <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-5 border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              High (P2)
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 text-warning flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">warning</span>
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-metric-display text-2xl text-on-surface font-bold">{highCount}</span>
              <span className="font-title-sm text-xs text-warning font-semibold">Warning</span>
            </div>
            <p className="font-label-xs text-[11px] text-on-surface-variant">
              Degraded throughput or replication delay
            </p>
          </div>
        </div>

        {/* Medium P3 */}
        <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-5 border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              Medium (P3)
            </span>
            <span className="w-8 h-8 rounded-lg bg-surface-container text-secondary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">info</span>
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-metric-display text-2xl text-on-surface font-bold">{mediumCount}</span>
              <span className="font-title-sm text-xs text-on-surface font-medium">Flagged</span>
            </div>
            <p className="font-label-xs text-[11px] text-on-surface-variant">
              Approaching capacity or IOPS threshold
            </p>
          </div>
        </div>

        {/* Resolved */}
        <div className="relative overflow-hidden rounded-xl bg-surface-container-lowest p-5 border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              Resolved (24h)
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-healthy flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">task_alt</span>
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-metric-display text-2xl text-healthy font-bold">{resolvedCount}</span>
              <span className="font-title-sm text-xs text-healthy font-semibold">Cleared</span>
            </div>
            <p className="font-label-xs text-[11px] text-on-surface-variant">
              Average time to resolution: 4.8 mins
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface-container-lowest p-3 rounded-xl border border-outline-variant/40">
        <div className="flex flex-wrap items-center gap-1 text-xs">
          {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 rounded-lg font-semibold uppercase tracking-wider transition-colors ${
                severityFilter === sev
                  ? 'bg-secondary text-on-secondary shadow-xs'
                  : 'text-on-surface-variant hover:bg-surface-container-low'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-48">
            <span className="material-symbols-outlined text-outline absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px]">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search alert title..."
              className="w-full bg-surface-container-low rounded-lg pl-8 pr-3 py-1.5 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:border-secondary"
            />
          </div>

          <div className="flex items-center bg-surface-container-low rounded-lg p-0.5 text-xs font-semibold">
            {(['all', 'active', 'acknowledged', 'resolved'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded capitalize transition-colors ${
                  statusFilter === st
                    ? 'bg-surface-container-lowest text-secondary shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Split View: Alert Feed Table (Left) + Detailed Incident Investigation Drawer (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Alerts Table */}
        <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden flex flex-col justify-between">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/40">
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Incident &amp; Impact</th>
                  <th className="py-2.5 px-3">Node / DB</th>
                  <th className="py-2.5 px-3">Detected</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {filtered.map((alert) => {
                  const isSelected = selectedAlert?.id === alert.id;
                  return (
                    <tr
                      key={alert.id}
                      onClick={() => setSelectedAlert(alert)}
                      className={`transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-surface-container-low/90 font-medium'
                          : 'hover:bg-surface-container-low/40'
                      }`}
                    >
                      <td className="py-3 px-3 align-top">
                        <StatusBadge status={alert.severity} size="sm" />
                      </td>
                      <td className="py-3 px-3 align-top max-w-xs">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="font-title-sm text-xs text-primary font-bold">
                            {alert.title}
                          </span>
                        </div>
                        <p className="text-on-surface-variant text-[11px] line-clamp-2">
                          {alert.description}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="flex flex-col">
                          <span className="font-semibold text-on-surface">{alert.server}</span>
                          <span className="font-mono text-[10px] text-outline">
                            {alert.database || alert.eventType}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top tabular-nums whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-semibold text-on-surface">{alert.timestamp}</span>
                          <span className="text-[10px] text-outline">Cluster monitor</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAlert(alert);
                          }}
                          className="px-2 py-1 bg-surface-container hover:bg-surface-container-high rounded text-secondary font-semibold text-[11px]"
                        >
                          Triage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="p-3 border-t border-outline-variant/20 bg-surface-container-low/30 text-[11px] text-outline flex items-center justify-between">
            <span>Showing {filtered.length} matching incidents</span>
            <span className="font-semibold text-secondary">Dispatcher Active</span>
          </div>
        </div>

        {/* Selected Incident Investigation Drawer */}
        <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs p-5 space-y-4">
          {selectedAlert ? (
            <>
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
                <div className="flex items-center gap-2">
                  <StatusBadge status={selectedAlert.severity} />
                  <span className="font-mono text-xs text-outline">{selectedAlert.id}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    selectedAlert.status === 'active'
                      ? 'bg-red-50 text-red-700'
                      : selectedAlert.status === 'acknowledged'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {selectedAlert.status}
                </span>
              </div>

              <div>
                <h3 className="font-headline-md text-base font-bold text-on-surface">
                  {selectedAlert.title}
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed mt-1">
                  {selectedAlert.description}
                </p>
              </div>

              <div className="p-3 bg-surface-container-low rounded-xl space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-outline">Affected Node:</span>
                  <span className="font-mono font-semibold text-on-surface">{selectedAlert.server}</span>
                </div>
                {selectedAlert.database && (
                  <div className="flex justify-between">
                    <span className="text-outline">Database Catalog:</span>
                    <span className="font-semibold text-on-surface">{selectedAlert.database}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-outline">Event Classification:</span>
                  <span className="text-secondary font-semibold">{selectedAlert.eventType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-outline">Specialist On-Call:</span>
                  <span className="font-semibold text-on-surface">
                    {selectedAlert.assignedTo || 'Dr. Sarah Jenkins (Super Admin)'}
                  </span>
                </div>
              </div>

              {selectedAlert.recommendedAction && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs">
                  <div className="flex items-center gap-1.5 font-bold mb-1">
                    <span className="material-symbols-outlined text-[16px]">lightbulb</span>
                    <span>Automated Remediation Advisor</span>
                  </div>
                  <p className="leading-relaxed text-[11px]">{selectedAlert.recommendedAction}</p>
                </div>
              )}

              {/* Triage Actions */}
              <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-end gap-2">
                {selectedAlert.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAlert.id, 'acknowledged')}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant/50 hover:bg-surface-container text-xs font-semibold"
                  >
                    Acknowledge
                  </button>
                )}
                {selectedAlert.status !== 'resolved' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedAlert.id, 'resolved')}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
                  >
                    Resolve Incident
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-center py-12 text-outline text-xs">
              Select an alert row to inspect forensics
            </div>
          )}
        </div>
      </div>

      {/* Configure Alert Rules Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-xl p-6 text-xs">
            <h3 className="font-headline-md text-base font-bold text-on-surface mb-2">
              Alert Trigger Rules &amp; Thresholds
            </h3>
            <div className="space-y-3 mt-3">
              <div>
                <label className="block font-semibold mb-1">Replication Lag Threshold (SLA)</label>
                <input
                  type="text"
                  defaultValue="2,000 ms"
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/40 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Connection Pool Warning Ceiling</label>
                <input
                  type="text"
                  defaultValue="85% capacity"
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/40 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Buffer Cache Alert Floor</label>
                <input
                  type="text"
                  defaultValue="95.0% hit ratio"
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/40 font-mono"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="px-3 py-1.5 rounded-lg border border-outline-variant/50 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  addToast('Alert Rules Updated', 'Threshold parameters and webhook targets saved.', 'success');
                  setShowConfigModal(false);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold shadow-xs hover:bg-blue-700 transition-colors"
              >
                Save Thresholds
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
