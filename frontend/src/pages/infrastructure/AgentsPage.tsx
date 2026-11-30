import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';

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
  const [showTokenModal, setShowTokenModal] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring Agents"
        subtitle="Manage zero-overhead eBPF agents deployed across database cluster host nodes"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
            All 4 Agents Operational
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowTokenModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-secondary text-on-secondary rounded-lg font-title-sm text-xs font-semibold shadow-xs hover:bg-secondary-container transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">key</span>
            Register New Agent
          </button>
        }
      />

      <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/40">
                <th className="py-2.5 px-4">Agent Name & ID</th>
                <th className="py-2.5 px-4">Server Host</th>
                <th className="py-2.5 px-4">Agent Version</th>
                <th className="py-2.5 px-4">OS Platform</th>
                <th className="py-2.5 px-4">Monitored DBs</th>
                <th className="py-2.5 px-4">Last Heartbeat</th>
                <th className="py-2.5 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {mockAgentList.map((agt) => (
                <tr key={agt.id} className="hover:bg-surface-container-low/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-on-surface">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-secondary text-[18px]">
                        memory
                      </span>
                      <span>{agt.name}</span>
                    </div>
                    <span className="font-mono text-[10px] text-outline">{agt.id}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-on-surface-variant">{agt.server}</td>
                  <td className="py-3 px-4 text-on-surface font-semibold">{agt.version}</td>
                  <td className="py-3 px-4 text-on-surface-variant">{agt.os}</td>
                  <td className="py-3 px-4 font-semibold text-on-surface">{agt.dbCount} engines</td>
                  <td className="py-3 px-4 text-outline tabular-nums">{agt.heartbeat}</td>
                  <td className="py-3 px-4 text-right">
                    <StatusBadge status={agt.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showTokenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-xl p-6">
            <h3 className="font-headline-md text-base font-bold text-on-surface mb-2">
              Agent Installation Instructions
            </h3>
            <p className="text-xs text-on-surface-variant mb-4">
              Execute this command on your database server to install and register the eBPF monitoring daemon.
            </p>

            <pre className="p-3 bg-surface-container-low rounded-lg font-mono text-[11px] text-primary overflow-x-auto border border-outline-variant/30 mb-4">
              curl -sSL https://get.dbsentinel.internal/install.sh | sudo bash -s -- --token dbs_agt_tok_8492048 --endpoint https://telemetry.dbsentinel.internal
            </pre>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTokenModal(false)}
                className="px-3.5 py-1.5 rounded-lg bg-secondary text-on-secondary font-semibold text-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
