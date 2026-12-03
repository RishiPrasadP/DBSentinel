import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { mapServerResponse, mapDatabaseResponse } from '@/utils/mappers';
import { ServerNode, DatabaseInstance } from '@/types';
import { useToast } from '@/context/ToastContext';
import { AddServerWizard } from '@/components/wizards/AddServerWizard';
import {
  ModalLayout,
  ModalHeader,
  ModalFooter,
  ConfirmationDialog,
  FormField,
  FormSelect,
  StatusIndicator,
} from '@/components/ui';
import {
  EmptyStateCard,
  ErrorStateBanner,
  SkeletonCardGrid,
} from '@/components/ui/EmptyStateCard';

export const ServersPage: React.FC = () => {
  const { addToast } = useToast();
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [databases, setDatabases] = useState<DatabaseInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedServerId, setSelectedServerId] = useState<string>('');
  const [envFilter, setEnvFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCollectorModal, setShowCollectorModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Edit Server state
  const [editHostname, setEditHostname] = useState('');
  const [editIp, setEditIp] = useState('');
  const [editRegion, setEditRegion] = useState('');
  const [editEnv, setEditEnv] = useState('Production');
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  // Collector Modal state
  const [revealToken, setRevealToken] = useState(false);
  const [probingCollector, setProbingCollector] = useState(false);

  const loadServers = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const [srvRes, dbRes] = await Promise.all([
        apiClient.get<any[]>('/servers'),
        apiClient.get<any[]>('/databases').catch(() => ({ data: [] })),
      ]);
      const mappedSrvs = (Array.isArray(srvRes?.data) ? srvRes.data : []).map(mapServerResponse);
      const mappedDbs = (Array.isArray(dbRes?.data) ? dbRes.data : []).map(mapDatabaseResponse);
      setServers(mappedSrvs);
      setDatabases(mappedDbs);
      setSelectedServerId((prev) =>
        prev && mappedSrvs.some((s) => s.id === prev) ? prev : mappedSrvs[0]?.id || ''
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load servers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadServers(true);
  }, [loadServers]);

  const filteredServers = servers.filter((s) => {
    if (envFilter !== 'all' && !s.environment.toLowerCase().includes(envFilter.toLowerCase())) {
      return false;
    }
    if (healthFilter !== 'all' && s.health.toLowerCase() !== healthFilter.toLowerCase()) {
      return false;
    }
    return true;
  });

  const selectedServer =
    servers.find((s) => s.id === selectedServerId) || filteredServers[0] || servers[0];

  const isServerMonitored =
    selectedServer &&
    selectedServer.agentStatus === 'connected' &&
    selectedServer.cpuUsagePercent !== null;

  const associatedDatabases = selectedServer
    ? databases.filter(
        (db) =>
          db.serverId === selectedServer.id || db.serverHostname === selectedServer.hostname
      )
    : [];

  const openEditModal = () => {
    if (!selectedServer) return;
    setEditHostname(selectedServer.hostname);
    setEditIp(selectedServer.ipAddress);
    setEditRegion(selectedServer.region);
    setEditEnv(selectedServer.environment);
    setEditErrors({});
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServer) return;
    const errs: Record<string, string> = {};
    if (!editHostname.trim()) errs.hostname = 'Hostname is required.';
    if (!editIp.trim()) errs.ip = 'IP address is required.';
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      const updated = await apiClient.put<any>(`/servers/${selectedServer.id}`, {
        hostname: editHostname.trim(),
        ip_address: editIp.trim(),
        region: editRegion.trim() || selectedServer.region,
        environment: editEnv,
      });
      const mapped = mapServerResponse(updated.data);
      setServers((prev) => prev.map((s) => (s.id === selectedServer.id ? mapped : s)));
      setShowEditModal(false);
      addToast('Server Updated', `Updated host configuration for ${mapped.hostname}.`, 'success');
    } catch (err) {
      addToast('Update Failed', err instanceof ApiError ? err.detail : 'Failed to update server.', 'error');
    }
  };

  const handleDeleteServer = async () => {
    if (!selectedServer) return;
    const removedHostname = selectedServer.hostname;
    const targetId = selectedServer.id;
    try {
      await apiClient.delete(`/servers/${targetId}`);
      const remaining = servers.filter((s) => s.id !== targetId);
      setServers(remaining);
      setSelectedServerId(remaining[0]?.id || '');
      setShowDeleteConfirm(false);
      addToast('Server Removed', `${removedHostname} has been removed from fleet monitoring.`, 'info');
    } catch (err) {
      setShowDeleteConfirm(false);
      addToast('Delete Failed', err instanceof ApiError ? err.detail : 'Failed to delete server.', 'error');
    }
  };

  const handleVerifyCollector = async () => {
    if (!selectedServer) return;
    setProbingCollector(true);
    try {
      const res = await apiClient.get<any>(`/servers/${selectedServer.id}`);
      const mapped = mapServerResponse(res.data);
      setServers((prev) => prev.map((s) => (s.id === selectedServer.id ? mapped : s)));
      if (mapped.agentStatus === 'connected') {
        addToast(
          'Collector Connected',
          `Verified active heartbeat from ${mapped.hostname}.`,
          'success'
        );
      } else {
        addToast(
          'Collector Not Connected',
          mapped.statusMessage || 'Awaiting initial heartbeat from host collector.',
          'warning'
        );
      }
    } catch (err) {
      addToast('Verification Failed', err instanceof ApiError ? err.detail : 'Unable to check collector status.', 'error');
    } finally {
      setProbingCollector(false);
    }
  };

  const onlineCount = servers.filter(
    (s) => s.agentStatus === 'connected' && s.health === 'healthy'
  ).length;
  const warningCount = servers.filter((s) => s.health === 'warning').length;
  const offlineOrCriticalCount = servers.filter(
    (s) => s.health === 'critical' || s.health === 'offline' || s.agentStatus === 'pending'
  ).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-500/12 border border-blue-500/25 px-2 py-0.5 rounded font-bold">
              Infrastructure Fleet
            </span>
            <span className="font-mono text-xs text-theme-muted">
              {servers.length} Nodes Registered
            </span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-theme-text tracking-tight">
            Servers
          </h1>
          <p className="text-xs text-theme-muted mt-0.5">
            Manage monitored database host servers, collector connectivity, and hardware health.
          </p>
        </div>

        {/* Filter Controls & Add Server */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-44">
            <FormSelect
              compact
              ariaLabel="Filter by Environment"
              value={envFilter}
              onChange={setEnvFilter}
              options={[
                { value: 'all', label: 'All Environments' },
                { value: 'production', label: 'Production' },
                { value: 'staging', label: 'Staging' },
                { value: 'dr', label: 'DR-Cluster' },
              ]}
            />
          </div>

          <div className="w-40">
            <FormSelect
              compact
              ariaLabel="Filter by Health Status"
              value={healthFilter}
              onChange={setHealthFilter}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'healthy', label: 'Healthy' },
                { value: 'warning', label: 'Warning' },
                { value: 'critical', label: 'Critical' },
                { value: 'offline', label: 'Offline / Pending' },
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-xs text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Add Server</span>
          </button>
        </div>
      </div>

      {error && <ErrorStateBanner message={error} onRetry={() => void loadServers(true)} />}
      {loading && <SkeletonCardGrid count={4} />}

      {/* Top Summary Strip (4 KPI Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-theme-card rounded-xl p-5 border border-theme-border shadow-card flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-theme-muted font-semibold">Total Servers</span>
            <span className="text-2xl text-theme-text font-bold leading-none tabular-nums">
              {servers.length}
            </span>
            <span className="text-[11px] text-theme-muted">Registered host nodes</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-blue-500">
            <span className="material-symbols-outlined text-[24px]">dns</span>
          </div>
        </div>

        <div className="bg-theme-card rounded-xl p-5 border border-theme-border shadow-card flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-theme-muted font-semibold">Online &amp; Healthy</span>
            <span className="text-2xl text-theme-text font-bold leading-none tabular-nums">
              {onlineCount}
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              {servers.length ? ((onlineCount / servers.length) * 100).toFixed(0) : 0}% fleet healthy
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500">
            <span className="material-symbols-outlined text-[24px]">check_circle</span>
          </div>
        </div>

        <div className="bg-theme-card rounded-xl p-5 border border-theme-border shadow-card flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-theme-muted font-semibold">Degraded / Warning</span>
            <span className="text-2xl text-amber-500 font-bold leading-none tabular-nums">
              {warningCount}
            </span>
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
              High CPU / Memory saturation
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-500">
            <span className="material-symbols-outlined text-[24px]">warning</span>
          </div>
        </div>

        <div className="bg-theme-card rounded-xl p-5 border border-theme-border shadow-card flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-theme-muted font-semibold">Offline / Pending</span>
            <span className="text-2xl text-rose-500 font-bold leading-none tabular-nums">
              {offlineOrCriticalCount}
            </span>
            <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
              Awaiting collector or critical
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-500/12 border border-rose-500/25 flex items-center justify-center text-rose-500">
            <span className="material-symbols-outlined text-[24px]">error</span>
          </div>
        </div>
      </div>

      {/* Split Layout: Server Inventory & Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Servers Inventory Table */}
        <div className="lg:col-span-7 bg-theme-card border border-theme-border rounded-xl shadow-card overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-4 border-b border-theme-border flex items-center justify-between bg-theme-subtle/50">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-blue-500 text-[20px]">dns</span>
                <h2 className="text-sm font-bold text-theme-text">
                  Servers Inventory ({filteredServers.length})
                </h2>
              </div>
              <span className="text-[11px] text-theme-muted">
                Select host to inspect or manage collector
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-theme-border text-theme-muted uppercase tracking-wider font-semibold text-[11px] bg-theme-base">
                    <th className="py-2.5 px-4">Hostname &amp; IP</th>
                    <th className="py-2.5 px-3">OS Platform</th>
                    <th className="py-2.5 px-3">Collector</th>
                    <th className="py-2.5 px-3 text-right">DBs</th>
                    <th className="py-2.5 px-3 text-right">Heartbeat</th>
                    <th className="py-2.5 px-4 text-right">Health</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme-border">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-theme-muted text-xs">
                        Loading servers...
                      </td>
                    </tr>
                  ) : filteredServers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-4">
                        <EmptyStateCard
                          compact
                          icon="dns"
                          title={servers.length === 0 ? 'No Servers Registered' : 'No Matching Servers'}
                          description={
                            servers.length === 0
                              ? 'Add your first host server to begin collector enrollment and OS telemetry.'
                              : 'No servers match the selected filters.'
                          }
                          primaryAction={
                            servers.length === 0
                              ? { label: 'Add Server', icon: 'add', onClick: () => setShowAddModal(true) }
                              : undefined
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    filteredServers.map((srv) => {
                      const isSelected = selectedServer?.id === srv.id;
                      const isPending = srv.agentStatus === 'pending' || srv.health === 'offline';

                      return (
                        <tr
                          key={srv.id}
                          onClick={() => setSelectedServerId(srv.id)}
                          className={`transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-500/10'
                              : 'hover:bg-theme-subtle/60'
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full flex-shrink-0 ${
                                  srv.health === 'healthy'
                                    ? 'bg-emerald-500'
                                    : srv.health === 'warning'
                                    ? 'bg-amber-500'
                                    : srv.health === 'offline'
                                    ? 'bg-slate-400'
                                    : 'bg-rose-500'
                                }`}
                              />
                              <div>
                                <div className="font-bold text-xs text-theme-text">
                                  {srv.hostname}
                                </div>
                                <span className="font-mono text-[11px] text-theme-muted">
                                  {srv.ipAddress}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-theme-muted max-w-[130px] truncate">
                            {srv.os}
                          </td>
                          <td className="py-3 px-3">
                            <StatusIndicator
                              tone={isPending ? 'warning' : 'success'}
                              label={isPending ? 'Pending' : 'Connected'}
                              size="sm"
                            />
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-theme-text">
                            {srv.databaseCount} DBs
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-theme-muted tabular-nums">
                            {srv.lastHeartbeat}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <StatusBadge status={srv.health} size="sm" />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3 border-t border-theme-border bg-theme-base/60 text-[11px] text-theme-muted flex items-center justify-between">
            <span>Showing {filteredServers.length} of {servers.length} servers</span>
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {onlineCount} Actively Streaming
            </span>
          </div>
        </div>

        {/* Right: Selected Server Detail Panel */}
        <div className="lg:col-span-5 bg-theme-card border border-theme-border rounded-xl shadow-card p-5 space-y-5">
          {selectedServer ? (
            <>
              {/* Header + Actions */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-theme-border">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-theme-text truncate">
                      {selectedServer.hostname}
                    </h2>
                    <StatusBadge status={selectedServer.health} size="sm" />
                  </div>
                  <p className="font-mono text-xs text-theme-muted mt-0.5">
                    {selectedServer.ipAddress} • {selectedServer.region}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openEditModal}
                    title="Edit Server"
                    className="p-1.5 rounded-lg border border-theme-border hover:bg-theme-subtle text-theme-muted hover:text-theme-text transition-colors"
                  >
                    <span className="material-symbols-outlined text-[17px]">edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    title="Delete Server"
                    className="p-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-rose-500 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[17px]">delete</span>
                  </button>
                </div>
              </div>

              {/* Collector Pending Banner */}
              {!isServerMonitored && (
                <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2">
                    <span className="material-symbols-outlined text-[18px] text-amber-500 mt-0.5">
                      sensors_off
                    </span>
                    <div>
                      <span className="font-bold text-theme-text block">
                        Collector Not Connected
                      </span>
                      <span className="text-[11px] text-theme-muted">
                        Host telemetry will appear once the collector daemon connects.
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCollectorModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold self-start sm:self-center flex-shrink-0"
                  >
                    Setup Collector
                  </button>
                </div>
              )}

              {/* 4 Hardware Metrics Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-theme-base border border-theme-border rounded-xl flex flex-col justify-between">
                  <div className="flex justify-between text-xs">
                    <span className="text-theme-muted">CPU ({selectedServer.cpuCores || '—'} Cores)</span>
                    <span className="font-bold text-theme-text tabular-nums">
                      {isServerMonitored && selectedServer.cpuUsagePercent !== null
                        ? `${selectedServer.cpuUsagePercent}%`
                        : '—'}
                    </span>
                  </div>
                  <div className="w-full bg-theme-subtle h-1.5 rounded-full mt-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        (selectedServer.cpuUsagePercent ?? 0) > 80 ? 'bg-rose-500' : 'bg-blue-500'
                      }`}
                      style={{
                        width: `${isServerMonitored ? selectedServer.cpuUsagePercent ?? 0 : 0}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="p-3 bg-theme-base border border-theme-border rounded-xl flex flex-col justify-between">
                  <div className="flex justify-between text-xs">
                    <span className="text-theme-muted">
                      Memory ({selectedServer.totalMemoryGb || '—'} GB)
                    </span>
                    <span className="font-bold text-amber-500 tabular-nums">
                      {isServerMonitored && selectedServer.ramUsagePercent !== null
                        ? `${selectedServer.ramUsagePercent}%`
                        : '—'}
                    </span>
                  </div>
                  <div className="w-full bg-theme-subtle h-1.5 rounded-full mt-2 overflow-hidden">
                    <div
                      className="bg-amber-500 h-full rounded-full"
                      style={{
                        width: `${isServerMonitored ? selectedServer.ramUsagePercent ?? 0 : 0}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="p-3 bg-theme-base border border-theme-border rounded-xl flex flex-col justify-between">
                  <div className="flex justify-between text-xs">
                    <span className="text-theme-muted">Storage Volume</span>
                    <span className="font-bold text-emerald-500 tabular-nums">
                      {isServerMonitored && selectedServer.diskUsagePercent !== null
                        ? `${selectedServer.diskUsagePercent}%`
                        : '—'}
                    </span>
                  </div>
                  <div className="w-full bg-theme-subtle h-1.5 rounded-full mt-2 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-full"
                      style={{
                        width: `${isServerMonitored ? selectedServer.diskUsagePercent ?? 0 : 0}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="p-3 bg-theme-base border border-theme-border rounded-xl flex flex-col justify-between">
                  <div className="flex justify-between text-xs">
                    <span className="text-theme-muted">Network Throughput</span>
                    <span className="font-bold text-theme-text tabular-nums">—</span>
                  </div>
                  <div className="w-full bg-theme-subtle h-1.5 rounded-full mt-2 overflow-hidden">
                    <div className="bg-blue-500 h-full rounded-full" style={{ width: '0%' }} />
                  </div>
                </div>
              </div>

              {/* Associated Databases */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs text-theme-text font-bold uppercase tracking-wider">
                    Associated Databases
                  </h3>
                  <span className="text-[11px] text-theme-muted">
                    {associatedDatabases.length} attached {associatedDatabases.length === 1 ? 'instance' : 'instances'}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-theme-border">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-theme-base text-theme-muted text-[10px] uppercase tracking-wider font-semibold border-b border-theme-border">
                        <th className="py-2 px-3">Database Name</th>
                        <th className="py-2 px-2">Engine</th>
                        <th className="py-2 px-2 text-right">Conns</th>
                        <th className="py-2 px-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-theme-border">
                      {associatedDatabases.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-theme-muted text-xs">
                            No databases attached to this host yet.
                          </td>
                        </tr>
                      ) : (
                        associatedDatabases.map((db) => (
                          <tr key={db.id} className="hover:bg-theme-subtle/40">
                            <td className="py-2.5 px-3 font-semibold max-w-[140px] truncate">
                              <Link
                                to={`/databases/${db.id}`}
                                className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-bold"
                              >
                                <span className="truncate">{db.name}</span>
                                <span className="material-symbols-outlined text-[12px] flex-shrink-0">
                                  open_in_new
                                </span>
                              </Link>
                            </td>
                            <td className="py-2.5 px-2 text-theme-muted font-mono text-[10px]">
                              {db.engine}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono text-[11px] text-theme-text">
                              {db.activeConnections ?? '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <StatusBadge status={db.health} size="sm" />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-theme-border flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCollectorModal(true)}
                  className="px-3 py-1.5 rounded-xl border border-theme-border bg-theme-subtle hover:bg-theme-hover text-xs font-semibold text-theme-text transition-colors"
                >
                  Collector Config
                </button>
                <button
                  type="button"
                  onClick={handleVerifyCollector}
                  disabled={probingCollector}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <span
                    className={`material-symbols-outlined text-[15px] ${
                      probingCollector ? 'animate-spin' : ''
                    }`}
                  >
                    {probingCollector ? 'refresh' : 'network_ping'}
                  </span>
                  <span>{probingCollector ? 'Pinging...' : 'Ping Collector'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-theme-muted">
              No servers registered. Click <strong>Add Server</strong> to onboard a node.
            </div>
          )}
        </div>
      </div>

      {/* 6-Step Add Server Wizard */}
      <AddServerWizard
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={(newServer) => {
          setServers((prev) => [newServer, ...prev]);
          setSelectedServerId(newServer.id);
        }}
      />

      {/* Edit Server Modal */}
      <ModalLayout
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        maxWidthClass="max-w-lg"
        ariaLabel="Edit Server Configuration"
      >
        <ModalHeader
          title="Edit Server Configuration"
          subtitle={selectedServer?.hostname}
          icon="tune"
          onClose={() => setShowEditModal(false)}
        />

        <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            <FormField
              label="Hostname / FQDN"
              required
              mono
              value={editHostname}
              onChange={(e) => setEditHostname(e.target.value)}
              error={editErrors.hostname}
            />

            <FormField
              label="IP Address"
              required
              mono
              value={editIp}
              onChange={(e) => setEditIp(e.target.value)}
              error={editErrors.ip}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormSelect
                label="Environment"
                value={editEnv}
                onChange={setEditEnv}
                options={[
                  { value: 'Production', label: 'Production' },
                  { value: 'Staging', label: 'Staging' },
                  { value: 'DR-Cluster', label: 'DR-Cluster' },
                  { value: 'Development', label: 'Development' },
                ]}
              />

              <FormField
                label="Region"
                value={editRegion}
                onChange={(e) => setEditRegion(e.target.value)}
              />
            </div>
          </div>

          <ModalFooter
            rightContent={
              <>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-xs font-semibold text-theme-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs"
                >
                  Save Changes
                </button>
              </>
            }
          />
        </form>
      </ModalLayout>

      {/* Server Collector Setup Modal */}
      <ModalLayout
        isOpen={showCollectorModal}
        onClose={() => {
          setRevealToken(false);
          setShowCollectorModal(false);
        }}
        maxWidthClass="max-w-xl"
        ariaLabel="Server Collector Setup"
      >
        <ModalHeader
          title="Collector Setup & Heartbeat Status"
          subtitle={selectedServer ? `${selectedServer.hostname} (${selectedServer.ipAddress})` : ''}
          icon="memory"
          onClose={() => {
            setRevealToken(false);
            setShowCollectorModal(false);
          }}
        />

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto text-xs">
          <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border flex items-center justify-between">
            <span className="font-semibold text-theme-text">Collector State</span>
            <StatusIndicator
              tone={isServerMonitored ? 'success' : 'warning'}
              label={isServerMonitored ? 'Connected & Reporting' : 'Awaiting Connection'}
              pulse={isServerMonitored}
            />
          </div>

          <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-theme-muted">
                Agent Registration Token
              </span>
              <button
                type="button"
                onClick={() => setRevealToken((v) => !v)}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">
                  {revealToken ? 'visibility_off' : 'visibility'}
                </span>
                <span>{revealToken ? 'Mask Token' : 'Reveal Token'}</span>
              </button>
            </div>
            <div className="font-mono text-xs text-theme-text bg-theme-card border border-theme-border px-3 py-2 rounded-lg">
              {revealToken
                ? `dbs_agt_${selectedServer?.id || 'node'}_948a7f21`
                : 'dbs_agt_••••••••••••••••••••'}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="font-bold text-theme-text block">Bootstrap Command</span>
            <pre className="p-3 rounded-xl bg-theme-base border border-theme-border font-mono text-[11px] text-slate-800 dark:text-sky-300 overflow-x-auto leading-relaxed">
              {`curl -sSL https://get.dbsentinel.io/agent.sh | sudo bash -s -- --token="${
                revealToken ? `dbs_agt_${selectedServer?.id || 'node'}_948a7f21` : '<AGENT_TOKEN>'
              }"`}
            </pre>
          </div>
        </div>

        <ModalFooter
          rightContent={
            <>
              <button
                type="button"
                onClick={handleVerifyCollector}
                disabled={probingCollector}
                className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-xs font-semibold text-theme-text flex items-center gap-1.5"
              >
                <span
                  className={`material-symbols-outlined text-[15px] ${
                    probingCollector ? 'animate-spin' : ''
                  }`}
                >
                  refresh
                </span>
                <span>{probingCollector ? 'Verifying...' : 'Verify Heartbeat'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRevealToken(false);
                  setShowCollectorModal(false);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Done
              </button>
            </>
          }
        />
      </ModalLayout>

      {/* Server Deletion Confirmation */}
      <ConfirmationDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteServer}
        title="Remove Server Node"
        subtitle="Destructive Action"
        variant="danger"
        confirmLabel="Remove Server"
        description={
          <span>
            Are you sure you want to remove{' '}
            <strong className="text-theme-text">{selectedServer?.hostname}</strong> from DBSentinel?
            Associated database telemetry will be detached until reassigned to a new host.
          </span>
        }
      />
    </div>
  );
};
