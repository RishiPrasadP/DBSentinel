import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useToast } from '@/context/ToastContext';
import { ModalLayout, ModalHeader, ModalFooter } from '@/components/ui';

interface AgentInfo {
  id: string;
  name: string;
  server: string;
  version: string;
  status: 'connected' | 'disconnected' | 'syncing';
  heartbeat: string;
  os: string;
  dbCount: number;
}

const mockAgentList: AgentInfo[] = [
  {
    id: 'agt-101',
    name: 'sentinel-ebpf-prod-01',
    server: 'prod-aurora-primary-01',
    version: 'v2.4.1-rc',
    status: 'connected',
    heartbeat: '1s ago',
    os: 'Ubuntu 24.04',
    dbCount: 6,
  },
  {
    id: 'agt-102',
    name: 'sentinel-ebpf-prod-02',
    server: 'prod-pg-us-east-cluster',
    version: 'v2.4.1-rc',
    status: 'connected',
    heartbeat: '2s ago',
    os: 'RHEL 9.3',
    dbCount: 14,
  },
  {
    id: 'agt-103',
    name: 'sentinel-ebpf-edge-09',
    server: 'edge-redis-stream-09',
    version: 'v2.4.0',
    status: 'connected',
    heartbeat: '1s ago',
    os: 'Debian 12',
    dbCount: 4,
  },
  {
    id: 'agt-104',
    name: 'sentinel-ebpf-dr-01',
    server: 'dr-mongo-shard-01',
    version: 'v2.3.9',
    status: 'syncing',
    heartbeat: '12s ago',
    os: 'Ubuntu 22.04',
    dbCount: 3,
  },
];

export const AgentsPage: React.FC = () => {
  const { addToast } = useToast();
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [revealToken, setRevealToken] = useState(false);
  const rawToken = 'dbs_agt_tok_8492048f7b2c';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring Agents"
        subtitle="Manage zero-overhead eBPF agents deployed across database cluster host nodes"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
            All 4 Agents Operational
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowTokenModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">key</span>
            <span>Register New Agent</span>
          </button>
        }
      />

      <div className="bg-theme-card border border-theme-border rounded-xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-theme-border text-theme-muted uppercase tracking-wider font-semibold text-[11px] bg-theme-base">
                <th className="py-2.5 px-4">Agent Name &amp; ID</th>
                <th className="py-2.5 px-4">Server Host</th>
                <th className="py-2.5 px-4">Agent Version</th>
                <th className="py-2.5 px-4">OS Platform</th>
                <th className="py-2.5 px-4">Monitored DBs</th>
                <th className="py-2.5 px-4">Last Heartbeat</th>
                <th className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-theme-border">
              {mockAgentList.map((agt) => (
                <tr key={agt.id} className="hover:bg-theme-subtle/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-theme-text">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-blue-500 text-[18px]">
                        memory
                      </span>
                      <span>{agt.name}</span>
                    </div>
                    <span className="font-mono text-[10px] text-theme-muted">{agt.id}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-theme-muted">{agt.server}</td>
                  <td className="py-3 px-4 text-theme-text font-semibold">{agt.version}</td>
                  <td className="py-3 px-4 text-theme-muted">{agt.os}</td>
                  <td className="py-3 px-4 font-semibold text-theme-text">{agt.dbCount} engines</td>
                  <td className="py-3 px-4 text-theme-muted tabular-nums">{agt.heartbeat}</td>
                  <td className="py-3 px-4 text-right">
                    <StatusBadge status={agt.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
          title="Agent Installation Instructions"
          subtitle="Deploy the read-only eBPF telemetry collector on your server host"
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
                Scoped Agent Secret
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
              {revealToken ? rawToken : 'dbs_agt_tok_••••••••••••'}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-theme-text">Shell Installer</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `curl -sSL https://get.dbsentinel.internal/install.sh | sudo bash -s -- --token ${rawToken} --endpoint https://telemetry.dbsentinel.internal`
                  );
                  addToast('Copied Command', 'Installer command copied to clipboard.', 'info');
                }}
                className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">content_copy</span>
                <span>Copy</span>
              </button>
            </div>
            <pre className="p-3 bg-theme-base rounded-xl font-mono text-[11px] text-slate-800 dark:text-sky-300 overflow-x-auto border border-theme-border leading-relaxed">
              {`curl -sSL https://get.dbsentinel.internal/install.sh | sudo bash -s -- --token ${
                revealToken ? rawToken : '<AGENT_SECRET>'
              } --endpoint https://telemetry.dbsentinel.internal`}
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
