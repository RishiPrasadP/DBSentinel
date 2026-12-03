import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { ModalLayout, ModalHeader, ModalFooter } from '@/components/ui';
import { EmptyStateCard, ErrorStateBanner, SkeletonCardGrid } from '@/components/ui/EmptyStateCard';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { mapServerResponse } from '@/utils/mappers';
import { ServerNode } from '@/types';

export const AgentsPage: React.FC = () => {
  const { addToast } = useToast();
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [revealToken, setRevealToken] = useState(false);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<any[]>('/servers');
      setServers((Array.isArray(res?.data) ? res.data : []).map(mapServerResponse));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load monitoring agents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const connectedCount = servers.filter((s) => s.agentStatus === 'connected').length;
  const endpointBase = window.location.origin + '/api/v1';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring Agents"
        subtitle="Manage zero-overhead telemetry collectors deployed across your registered host servers"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-blue-500/12 border border-blue-500/25 text-blue-700 dark:text-blue-400 text-xs font-semibold">
            {connectedCount} / {servers.length} Connected
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowTokenModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">key</span>
            <span>Agent Enrollment Guide</span>
          </button>
        }
      />

      {error && <ErrorStateBanner message={error} onRetry={() => void loadAgents()} />}

      {loading ? (
        <SkeletonCardGrid count={3} />
      ) : servers.length === 0 ? (
        <EmptyStateCard
          icon="memory"
          title="No Monitoring Agents Deployed"
          description="Register a host server first to generate collector enrollment credentials and monitor daemon heartbeats."
          primaryAction={{
            label: 'View Enrollment Guide',
            icon: 'key',
            onClick: () => setShowTokenModal(true),
          }}
        />
      ) : (
        <div className="bg-theme-card border border-theme-border rounded-xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-theme-border text-theme-muted uppercase tracking-wider font-semibold text-[11px] bg-theme-base">
                  <th className="py-2.5 px-4">Collector Name &amp; ID</th>
                  <th className="py-2.5 px-4">Server Host</th>
                  <th className="py-2.5 px-4">Version / Protocol</th>
                  <th className="py-2.5 px-4">OS Platform</th>
                  <th className="py-2.5 px-4">Monitored DBs</th>
                  <th className="py-2.5 px-4">Last Heartbeat</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-border">
                {servers.map((srv) => (
                  <tr key={srv.id} className="hover:bg-theme-subtle/50 transition-colors">
                    <td className="py-3 px-4 font-bold text-theme-text">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-blue-500 text-[18px]">
                          memory
                        </span>
                        <span>collector-{srv.hostname}</span>
                      </div>
                      <span className="font-mono text-[10px] text-theme-muted">{srv.id}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-theme-muted">{srv.hostname}</td>
                    <td className="py-3 px-4 text-theme-text font-semibold">{srv.agentVersion}</td>
                    <td className="py-3 px-4 text-theme-muted">{srv.os}</td>
                    <td className="py-3 px-4 font-semibold text-theme-text">
                      {srv.databaseCount} {srv.databaseCount === 1 ? 'engine' : 'engines'}
                    </td>
                    <td className="py-3 px-4 text-theme-muted tabular-nums">{srv.lastHeartbeat}</td>
                    <td className="py-3 px-4 text-right">
                      <StatusBadge
                        status={srv.agentStatus === 'connected' ? 'connected' : srv.agentStatus === 'pending' ? 'pending' : 'disconnected'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalLayout
        isOpen={showTokenModal}
        onClose={() => {
          setRevealToken(false);
          setShowTokenModal(false);
        }}
        maxWidthClass="max-w-lg"
        ariaLabel="Agent Installation Instructions"
      >
        <ModalHeader
          title="Collector Heartbeat Endpoint"
          subtitle="Configure your telemetry agent to push host heartbeats to your workspace server ID"
          icon="key"
          onClose={() => {
            setRevealToken(false);
            setShowTokenModal(false);
          }}
        />

        <div className="p-5 sm:p-6 space-y-4 text-xs overflow-y-auto">
          <div className="p-3 rounded-xl bg-theme-base border border-theme-border space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-theme-muted">
                Ingest API Base
              </span>
              <button
                type="button"
                onClick={() => setRevealToken((v) => !v)}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">
                  {revealToken ? 'visibility_off' : 'visibility'}
                </span>
                <span>{revealToken ? 'Mask' : 'Reveal'}</span>
              </button>
            </div>
            <div className="font-mono text-xs text-theme-text bg-theme-card border border-theme-border px-3 py-2 rounded-lg">
              {revealToken ? `${endpointBase}/servers/<SERVER_ID>/heartbeat` : `${endpointBase}/servers/••••••/heartbeat`}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-theme-text">Heartbeat Push Example</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `curl -X POST "${endpointBase}/servers/<SERVER_ID>/heartbeat" -H "Authorization: Bearer <ACCESS_TOKEN>" -H "Content-Type: application/json" -d '{"cpu_usage_percent":12.4,"ram_usage_percent":38.1,"disk_usage_percent":24.0}'`
                  );
                  addToast('Copied Command', 'Heartbeat example copied to clipboard.', 'info');
                }}
                className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">content_copy</span>
                <span>Copy</span>
              </button>
            </div>
            <pre className="p-3 bg-theme-base rounded-xl font-mono text-[11px] text-slate-800 dark:text-sky-300 overflow-x-auto border border-theme-border leading-relaxed">
              {`curl -X POST "${endpointBase}/servers/<SERVER_ID>/heartbeat" \\\n  -H "Authorization: Bearer ${revealToken ? '<ACCESS_TOKEN>' : '••••••••'}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"cpu_usage_percent": 12.4, "ram_usage_percent": 38.1}'`}
            </pre>
          </div>
        </div>

        <ModalFooter
          rightContent={
            <button
              type="button"
              onClick={() => {
                setRevealToken(false);
                setShowTokenModal(false);
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
            >
              Done
            </button>
          }
        />
      </ModalLayout>
    </div>
  );
};
