import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { mockServers, mockDatabases } from '@/services/mock/mockData';
import { ServerNode } from '@/types';
import { useToast } from '@/context/ToastContext';
import { AddServerWizard } from '@/components/wizards/AddServerWizard';

export const ServersPage: React.FC = () => {
  const { addToast } = useToast();
  const [servers, setServers] = useState<ServerNode[]>(mockServers);
  const [selectedServer, setSelectedServer] = useState<ServerNode>(mockServers[0]);
  const [envFilter, setEnvFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // Form state
  const [newHostname, setNewHostname] = useState('');
  const [newIp, setNewIp] = useState('');
  const [newRegion, setNewRegion] = useState('us-east-1 (N. Virginia)');
  const [newEnv, setNewEnv] = useState('Production (US-East)');

  const filteredServers = servers.filter((s) => {
    if (envFilter !== 'all' && !s.environment.toLowerCase().includes(envFilter.toLowerCase())) return false;
    if (healthFilter !== 'all' && s.health.toLowerCase() !== healthFilter.toLowerCase()) return false;
    return true;
  });

  const handleAddServer = (e: React.FormEvent) => {
    e.preventDefault();
    const created: ServerNode = {
      id: `srv-${Date.now().toString().slice(-4)}`,
      hostname: newHostname || `prod-node-${servers.length + 1}`,
      ipAddress: newIp || `10.142.18.${servers.length + 50}`,
      os: 'Ubuntu 24.04 LTS (Kernel 6.8)',
      region: newRegion,
      environment: newEnv,
      agentStatus: 'connected',
      agentVersion: 'v2.4.1-rc',
      lastHeartbeat: '1s ago',
      cpuCores: 32,
      totalMemoryGb: 128,
      databaseCount: 3,
      health: 'healthy',
      cpuUsagePercent: 24.5,
      ramUsagePercent: 48.0,
      diskUsagePercent: 39.2,
    };
    setServers([created, ...servers]);
    setSelectedServer(created);
    setShowAddModal(false);
    setNewHostname('');
    setNewIp('');
    addToast('Server Host Registered', `Node ${created.hostname} (${created.ipAddress}) joined cluster.`, 'success');
  };

  // Associated databases for selected server
  const associatedDatabases = mockDatabases.filter(
    (db) => db.serverId === selectedServer.id || db.serverHostname === selectedServer.hostname
  );

  return (
    <div className="space-y-6">
      {/* Page Header matching Stitch design */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-label-xs text-[11px] uppercase tracking-wider text-secondary bg-secondary-fixed px-2 py-0.5 rounded font-bold">
              Infrastructure Fleet
            </span>
            <span className="font-code-inline text-xs text-outline">
              48 Nodes Monitored
            </span>
          </div>
          <h1 className="font-headline-lg text-2xl lg:text-3xl font-bold text-primary tracking-tight">
            Servers
          </h1>
          <p className="font-body-md text-xs text-on-surface-variant mt-0.5">
            Manage monitored database host servers, agent connectivity, and hardware health.
          </p>
        </div>

        {/* Filter Controls & Add Server */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <select
              aria-label="Filter by Environment"
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              className="bg-surface-container-lowest border border-outline-variant/40 shadow-xs rounded-lg pl-3 pr-8 py-2 font-body-sm text-xs text-on-surface focus:outline-none cursor-pointer appearance-none"
            >
              <option value="all">All Environments</option>
              <option value="production">Production</option>
              <option value="staging">Staging</option>
              <option value="dr">DR-Cluster</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2.5 top-2 text-[18px]">
              expand_more
            </span>
          </div>

          <div className="relative">
            <select
              aria-label="Filter by Health Status"
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value)}
              className="bg-surface-container-lowest border border-outline-variant/40 shadow-xs rounded-lg pl-3 pr-8 py-2 font-body-sm text-xs text-on-surface focus:outline-none cursor-pointer appearance-none"
            >
              <option value="all">All Statuses</option>
              <option value="healthy">Healthy</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
            <span className="material-symbols-outlined text-outline pointer-events-none absolute right-2.5 top-2 text-[18px]">
              expand_more
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="bg-secondary hover:bg-secondary-container text-on-secondary px-4 py-2 rounded-lg shadow-xs font-title-sm text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Add Server</span>
          </button>
        </div>
      </div>

      {/* Top Summary Strip (4 KPI Bento Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Servers */}
        <div className="bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/40 shadow-xs flex items-center justify-between hover:shadow-md transition-shadow">
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Total Servers</span>
            <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">48</span>
            <span className="font-body-sm text-[11px] text-outline">Across 4 cloud regions</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-surface-container-low flex items-center justify-center text-secondary">
            <span className="material-symbols-outlined text-[24px]">dns</span>
          </div>
        </div>

        {/* Card 2: Online & Healthy */}
        <div className="bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/40 shadow-xs flex items-center justify-between hover:shadow-md transition-shadow">
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Online &amp; Healthy</span>
            <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">45</span>
            <span className="font-body-sm text-[11px] text-secondary font-semibold">93.8% fleet availability</span>
          </div>
          <div className="relative w-11 h-11 flex items-center justify-center">
            <svg className="w-11 h-11 -rotate-90 text-secondary" viewBox="0 0 36 36">
              <circle className="text-surface-container" cx="18" cy="18" fill="none" r="15" stroke="currentColor" strokeWidth="3.5" />
              <circle
                cx="18"
                cy="18"
                fill="none"
                r="15"
                stroke="currentColor"
                strokeDasharray="94.2"
                strokeDashoffset="5.8"
                strokeLinecap="round"
                strokeWidth="3.5"
              />
            </svg>
            <span className="material-symbols-outlined text-[16px] text-secondary absolute">check_circle</span>
          </div>
        </div>

        {/* Card 3: Degraded / Warning */}
        <div className="bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/40 shadow-xs flex items-center justify-between hover:shadow-md transition-shadow">
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Degraded / Warning</span>
            <span className="font-metric-display text-2xl text-warning font-bold leading-none">2</span>
            <span className="font-body-sm text-[11px] text-warning font-semibold">High CPU / Memory saturation</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 flex items-center justify-center text-warning">
            <span className="material-symbols-outlined text-[24px]">warning</span>
          </div>
        </div>

        {/* Card 4: Offline / Critical */}
        <div className="bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/40 shadow-xs flex items-center justify-between hover:shadow-md transition-shadow">
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold">Offline / Critical</span>
            <span className="font-metric-display text-2xl text-error font-bold leading-none">1</span>
            <span className="font-body-sm text-[11px] text-error font-semibold">Agent heartbeat timeout</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-red-50 flex items-center justify-center text-error">
            <span className="material-symbols-outlined text-[24px]">error</span>
          </div>
        </div>
      </div>

      {/* Split Layout: Server Inventory (Left) and Server Detail Deep-Dive (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Servers Inventory Table */}
        <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-4 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-low/40">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-[20px]">dns</span>
                <h2 className="font-headline-md text-sm font-bold text-on-surface">
                  Servers Inventory ({filteredServers.length})
                </h2>
              </div>
              <span className="text-[11px] text-outline">Select server to inspect hardware metrics</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/20">
                    <th className="py-2.5 px-4">Hostname &amp; IP</th>
                    <th className="py-2.5 px-3">OS Platform</th>
                    <th className="py-2.5 px-3">Agent</th>
                    <th className="py-2.5 px-3 text-right">DBs</th>
                    <th className="py-2.5 px-3 text-right">Heartbeat</th>
                    <th className="py-2.5 px-4 text-right">Health</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {filteredServers.map((srv) => {
                    const isSelected = selectedServer.id === srv.id;
                    return (
                      <tr
                        key={srv.id}
                        onClick={() => setSelectedServer(srv)}
                        className={`transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-surface-container-low font-semibold'
                            : 'hover:bg-surface-container-low/50'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                srv.health === 'healthy'
                                  ? 'bg-secondary'
                                  : srv.health === 'warning'
                                  ? 'bg-warning'
                                  : 'bg-error'
                              }`}
                            />
                            <div>
                              <div className="font-title-sm text-xs text-on-surface">{srv.hostname}</div>
                              <span className="font-code-inline text-[11px] text-outline font-normal">
                                {srv.ipAddress}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-on-surface-variant max-w-[120px] truncate">
                          {srv.os}
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 font-label-xs text-[11px] text-healthy font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-healthy"></span>
                            {srv.agentStatus}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-code-inline text-on-surface">
                          {srv.databaseCount} DBs
                        </td>
                        <td className="py-3 px-3 text-right font-code-inline text-outline tabular-nums">
                          {srv.lastHeartbeat}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <StatusBadge status={srv.health} size="sm" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3 border-t border-outline-variant/20 bg-surface-container-low/30 text-[11px] text-outline flex items-center justify-between">
            <span>Showing {filteredServers.length} servers in scope</span>
            <span className="font-semibold text-secondary">All Daemons Synchronized</span>
          </div>
        </div>

        {/* Right: Selected Server Detail Panel matching Stitch design */}
        <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs p-5 space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-headline-md text-base font-bold text-on-surface">
                  {selectedServer.hostname}
                </h2>
                <StatusBadge status={selectedServer.health} size="sm" />
              </div>
              <p className="font-code-inline text-xs text-outline mt-0.5">
                {selectedServer.ipAddress} • {selectedServer.region}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded bg-surface-container text-secondary font-label-xs text-[11px] font-semibold">
              {selectedServer.environment}
            </span>
          </div>

          {/* 4 Hardware Metrics Cards with Sparklines */}
          <div className="grid grid-cols-2 gap-3">
            {/* CPU */}
            <div className="p-3 bg-surface-container-low rounded-xl flex flex-col justify-between">
              <div className="flex justify-between text-xs">
                <span className="text-outline">CPU ({selectedServer.cpuCores} Cores)</span>
                <span className="font-bold text-primary">{selectedServer.cpuUsagePercent}%</span>
              </div>
              <div className="w-full bg-surface-container h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full rounded-full ${selectedServer.cpuUsagePercent > 80 ? 'bg-error' : 'bg-secondary'}`}
                  style={{ width: `${selectedServer.cpuUsagePercent}%` }}
                />
              </div>
            </div>

            {/* RAM */}
            <div className="p-3 bg-surface-container-low rounded-xl flex flex-col justify-between">
              <div className="flex justify-between text-xs">
                <span className="text-outline">Memory ({selectedServer.totalMemoryGb} GB)</span>
                <span className="font-bold text-warning">{selectedServer.ramUsagePercent}%</span>
              </div>
              <div className="w-full bg-surface-container h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-warning h-full rounded-full"
                  style={{ width: `${selectedServer.ramUsagePercent}%` }}
                />
              </div>
            </div>

            {/* Disk Usage */}
            <div className="p-3 bg-surface-container-low rounded-xl flex flex-col justify-between">
              <div className="flex justify-between text-xs">
                <span className="text-outline">Storage Volume</span>
                <span className="font-bold text-healthy">{selectedServer.diskUsagePercent}%</span>
              </div>
              <div className="w-full bg-surface-container h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-healthy h-full rounded-full"
                  style={{ width: `${selectedServer.diskUsagePercent}%` }}
                />
              </div>
            </div>

            {/* Network Throughput */}
            <div className="p-3 bg-surface-container-low rounded-xl flex flex-col justify-between">
              <div className="flex justify-between text-xs">
                <span className="text-outline">Network Throughput</span>
                <span className="font-bold text-primary">1.2 Gbps</span>
              </div>
              <div className="w-full bg-surface-container h-1.5 rounded-full mt-2 overflow-hidden">
                <div className="bg-secondary h-full rounded-full" style={{ width: '62%' }} />
              </div>
            </div>
          </div>

          {/* Associated Databases List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-title-sm text-xs text-on-surface font-bold uppercase tracking-wider">
                Associated Databases
              </h3>
              <span className="font-label-xs text-[11px] text-outline">
                {associatedDatabases.length > 0 ? `${associatedDatabases.length} active instances` : `${selectedServer.databaseCount} instances linked`}
              </span>
            </div>

            <div className="overflow-x-auto rounded-lg border border-outline-variant/30">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-outline text-[10px] uppercase tracking-wider font-semibold">
                    <th className="py-2 px-3">Database Name</th>
                    <th className="py-2 px-2">Engine</th>
                    <th className="py-2 px-2 text-right">Active Conns</th>
                    <th className="py-2 px-3 text-right">Health</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {(associatedDatabases.length > 0 ? associatedDatabases : mockDatabases.slice(0, 3)).map((db) => (
                    <tr key={db.id} className="hover:bg-surface-container-low/40">
                      <td className="py-2.5 px-3 font-semibold text-on-surface max-w-[130px] truncate">
                        <Link
                          to={`/databases/${db.id}`}
                          className="text-blue-500 hover:underline flex items-center gap-1 font-bold"
                          title="View database details"
                        >
                          <span>{db.name}</span>
                          <span className="material-symbols-outlined text-[12px]">open_in_new</span>
                        </Link>
                      </td>
                      <td className="py-2.5 px-2 text-on-surface-variant font-mono text-[10px]">
                        {db.engine}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-[11px]">
                        {db.activeConnections}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <StatusBadge status={db.health} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Quick Node Actions */}
          <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => addToast('Daemon Ping Sent', `Daemon response from ${selectedServer.hostname}: 0.42ms RTT (Healthy).`, 'success')}
              className="px-3 py-1.5 rounded-lg border border-outline-variant/50 hover:bg-surface-container text-xs font-semibold text-on-surface transition-colors"
            >
              Ping Daemon
            </button>
            <button
              type="button"
              onClick={() => addToast('Live Stream Subscribed', `Now listening to high-res telemetry socket for ${selectedServer.hostname}.`, 'info')}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold transition-colors shadow-xs"
            >
              Stream Telemetry
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Step Add Server Wizard */}
      <AddServerWizard
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={(newServer) => {
          setServers([newServer, ...servers]);
          setSelectedServer(newServer);
        }}
      />
    </div>
  );
};
