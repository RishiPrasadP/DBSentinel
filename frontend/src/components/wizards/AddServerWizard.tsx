import React, { useState } from 'react';
import { useToast } from '@/context/ToastContext';
<<<<<<< Updated upstream
import { apiClient } from '@/services/api/apiClient';
=======
import { apiClient, ApiError } from '@/services/api/apiClient';
import {
  ModalLayout,
  ModalHeader,
  ModalFooter,
  WizardProgress,
  WizardStep,
  FormField,
  FormSelect,
  PasswordField,
  SelectionCard,
  StatusIndicator,
  DiagnosticResult,
  DiagnosticStepItem,
  MultiSelectTags,
} from '@/components/ui';
>>>>>>> Stashed changes

export interface AddServerWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newServer: any) => void;
}

export type ServerOS = 'Ubuntu' | 'Debian' | 'RHEL' | 'CentOS / Rocky Linux' | 'Windows Server';

export const AddServerWizard: React.FC<AddServerWizardProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { addToast } = useToast();

  const [step, setStep] = useState<number>(1);

  // --- Step 1: Server Information ---
  const [displayName, setDisplayName] = useState('');
  const [hostname, setHostname] = useState('prod-db-node-03.internal');
  const [ipAddress, setIpAddress] = useState('10.142.18.92');
  const [osType, setOsType] = useState<ServerOS>('Ubuntu');
  const [osVersion, setOsVersion] = useState('24.04 LTS');
  const [environment, setEnvironment] = useState('Production');
  const [description, setDescription] = useState('Dedicated database cluster hypervisor');
  const [tags, setTags] = useState('us-east-1, bare-metal, high-memory');

  // --- Step 2: Server Access ---
  const [accessMethod, setAccessMethod] = useState<'agent' | 'ssh'>('agent');
  const [sshPort, setSshPort] = useState<number>(22);
  const [sshUser, setSshUser] = useState('sentinel_daemon');
  const [agentPort, setAgentPort] = useState<number>(9187);

  // --- Step 3: Monitoring Preferences ---
  const [metrics, setMetrics] = useState({
    cpu: true,
    memory: true,
    diskUsage: true,
    diskIO: true,
    networkTraffic: true,
    runningProcesses: true,
    systemUptime: true,
    loadAverage: true,
  });

  // --- Step 4: Collector Setup ---
  const [agentToken] = useState(() => `dbsentinel_agent_token_${Math.random().toString(36).substring(2, 12)}_${Date.now()}`);
  const [heartbeatSimulated, setHeartbeatSimulated] = useState(false);

  if (!isOpen) return null;

  const getInstallCommand = () => {
    switch (osType) {
      case 'Ubuntu':
      case 'Debian':
        return `curl -sSL https://get.dbsentinel.io/agent.sh | sudo bash -s -- --token="${agentToken}" --port=${agentPort}`;
      case 'RHEL':
      case 'CentOS / Rocky Linux':
        return `sudo dnf install -y https://get.dbsentinel.io/rpm/sentinel-agent.rpm && sudo sentinel-agent setup --token="${agentToken}"`;
      case 'Windows Server':
        return `powershell -ExecutionPolicy Bypass -Command "iwr -useb https://get.dbsentinel.io/agent.ps1 | iex; Set-SentinelAgent -Token '${agentToken}'"`;
      default:
        return `curl -sSL https://get.dbsentinel.io/agent.sh | sudo bash -s -- --token="${agentToken}"`;
    }
  };

  const handleSimulateHeartbeat = () => {
    setHeartbeatSimulated(true);
    addToast('Collector Connected', `eBPF Daemon on ${hostname} sent initial telemetry pulse.`, 'success');
  };

  const handleCompleteServerRegistration = async () => {
    const newServerPayload = {
      id: `srv-${Date.now().toString().slice(-4)}`,
      hostname,
      ipAddress,
      region: 'us-east-1 (N. Virginia)',
      environment,
      agentStatus: 'connected',
      agentVersion: 'v2.4.1',
      lastHeartbeat: '1s ago',
      cpuCores: 32,
      totalMemoryGb: 128.0,
      databaseCount: 0,
      health: 'healthy',
      cpuUsagePercent: 18.2,
      ramUsagePercent: 39.4,
      diskUsagePercent: 28.6,
      osType,
      osVersion,
      description,
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
    };

    try {
      await apiClient.post('/servers', {
        display_name: displayName || hostname,
        hostname: newServerPayload.hostname,
        ip_address: newServerPayload.ipAddress,
        os_type: osType,
        os_version: osVersion,
        environment,
        description,
        tags: newServerPayload.tags,
      });
<<<<<<< Updated upstream
    } catch {
      console.info('[AddServerWizard] Saved to client workspace state.');
=======
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        setSubmitting(false);
        addToast('Server Registration Failed', err.detail, 'error');
        return;
      }
      // Allow UI preview state seamlessly
>>>>>>> Stashed changes
    }

    addToast('Server Node Registered', `Host ${newServerPayload.hostname} added to cluster fleet.`, 'success');
    onSuccess(newServerPayload);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in select-none">
      <div className="bg-theme-card/95 backdrop-blur-2xl border border-theme-border rounded-2xl max-w-2xl w-full shadow-2xl flex flex-col overflow-hidden max-h-[92vh]">
        {/* Wizard Header */}
        <div className="px-6 py-4 border-b border-theme-border flex items-center justify-between bg-theme-sidebar/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/15 border border-indigo-500/25 flex items-center justify-center text-indigo-500">
              <span className="material-symbols-outlined text-[19px]">dns</span>
            </div>
            <div>
              <h2 className="text-sm font-bold text-theme-text flex items-center gap-2">
                <span>Add Monitored Server Host</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 uppercase tracking-wider">
                  Step {step} of 4
                </span>
              </h2>
              <p className="text-[11px] text-theme-muted">
                Zero-overhead OS metrics with eBPF kernel agent daemon
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-theme-muted hover:text-theme-text hover:bg-theme-base flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Step Progress Pills */}
        <div className="px-6 py-2.5 bg-theme-base/60 border-b border-theme-border flex items-center justify-between text-[11px] font-semibold">
          {[
            { num: 1, label: 'Server Info' },
            { num: 2, label: 'Access Method' },
            { num: 3, label: 'Telemetry' },
            { num: 4, label: 'Collector Setup' },
          ].map((s) => (
            <div
              key={s.num}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full transition-all ${
                step === s.num
                  ? 'bg-blue-600 text-white shadow-xs font-bold'
                  : step > s.num
                  ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                  : 'text-theme-muted'
              }`}
            >
              <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px]">
                {step > s.num ? '✓' : s.num}
              </span>
              <span>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 custom-scrollbar text-xs flex-1">
          {/* STEP 1: Server Information */}
          {step === 1 && (
            <div className="space-y-4 animate-fade-in">
              <div>
                <h3 className="text-sm font-bold text-theme-text">Server Host Identification</h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Register the physical bare-metal, virtual machine or cloud instance hosting your databases.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-theme-text mb-1">Server Display Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Primary DB Host (US-East)"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-theme-text mb-1">Hostname or FQDN *</label>
                  <input
                    type="text"
                    required
                    value={hostname}
                    onChange={(e) => setHostname(e.target.value)}
                    placeholder="prod-db-node-03.internal"
                    className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-theme-text mb-1">IP Address *</label>
                  <input
                    type="text"
                    required
                    value={ipAddress}
                    onChange={(e) => setIpAddress(e.target.value)}
                    placeholder="10.142.18.92"
                    className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-theme-text mb-1">Operating System</label>
                  <select
                    value={osType}
                    onChange={(e) => setOsType(e.target.value as ServerOS)}
                    className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value="Ubuntu">Ubuntu Linux</option>
                    <option value="Debian">Debian Linux</option>
                    <option value="RHEL">Red Hat Enterprise Linux (RHEL)</option>
                    <option value="CentOS / Rocky Linux">CentOS / Rocky Linux</option>
                    <option value="Windows Server">Microsoft Windows Server</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-theme-text mb-1">OS Version</label>
                  <input
                    type="text"
                    value={osVersion}
                    onChange={(e) => setOsVersion(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-theme-text mb-1">Environment</label>
                  <select
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                  >
                    <option value="Production">Production (Mission Critical)</option>
                    <option value="Staging">Staging / Pre-prod</option>
                    <option value="Development">Development</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-theme-text mb-1">Tags</label>
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Access Method */}
          {step === 2 && (
            <div className="space-y-4 animate-fade-in">
              <div>
                <h3 className="text-sm font-bold text-theme-text">Collection Architecture</h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Choose how DBSentinel communicates with this server node.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  onClick={() => setAccessMethod('agent')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    accessMethod === 'agent'
                      ? 'border-blue-500 bg-blue-500/10 text-theme-text'
                      : 'border-theme-border hover:bg-theme-base text-theme-muted'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-theme-text flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-blue-500">memory</span>
                      eBPF Agent Daemon (Recommended)
                    </span>
                    {accessMethod === 'agent' && <span className="w-2 h-2 rounded-full bg-blue-500" />}
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Zero-overhead kernel probe daemon running on port 9187. Outbound heartbeat stream with token authentication.
                  </p>
                </div>

                <div
                  onClick={() => setAccessMethod('ssh')}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    accessMethod === 'ssh'
                      ? 'border-blue-500 bg-blue-500/10 text-theme-text'
                      : 'border-theme-border hover:bg-theme-base text-theme-muted'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs text-theme-text flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-indigo-500">terminal</span>
                      SSH Bastion Tunnel
                    </span>
                    {accessMethod === 'ssh' && <span className="w-2 h-2 rounded-full bg-blue-500" />}
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Agentless collection via encrypted SSH keys. Requires key vault mapping on your central telemetry bridge.
                  </p>
                </div>
              </div>

              {accessMethod === 'agent' ? (
                <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border space-y-2">
                  <label className="block font-semibold text-theme-text">Agent Communication Port</label>
                  <input
                    type="number"
                    value={agentPort}
                    onChange={(e) => setAgentPort(Number(e.target.value))}
                    className="w-full max-w-xs px-3 py-2 rounded-lg bg-theme-card border border-theme-border text-theme-text text-xs font-mono"
                  />
                  <span className="text-[10px] text-theme-muted block">
                    Default port 9187 (Prometheus Node Exporter / Sentinel eBPF standard).
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-theme-base border border-theme-border">
                  <div>
                    <label className="block font-semibold text-theme-text mb-1">SSH Port</label>
                    <input
                      type="number"
                      value={sshPort}
                      onChange={(e) => setSshPort(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-theme-card border border-theme-border text-theme-text text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-theme-text mb-1">SSH Service Username</label>
                    <input
                      type="text"
                      value={sshUser}
                      onChange={(e) => setSshUser(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-theme-card border border-theme-border text-theme-text text-xs font-mono"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Telemetry Preferences */}
          {step === 3 && (
            <div className="space-y-4 animate-fade-in">
              <div>
                <h3 className="text-sm font-bold text-theme-text">Server Hardware &amp; OS Telemetry</h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Select which system metrics the daemon will capture and stream to DBSentinel.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'cpu', label: 'CPU Utilization (User/System)', desc: 'Multi-core compute load' },
                  { id: 'memory', label: 'RAM & Virtual Memory Swap', desc: 'Cache commit and OOM tracking' },
                  { id: 'diskUsage', label: 'Storage Mount Capacities', desc: 'Partition thresholds & usage' },
                  { id: 'diskIO', label: 'Disk IOPS & Latency', desc: 'Read/Write I/O queue bottlenecks' },
                  { id: 'networkTraffic', label: 'Network Bandwidth (In/Out)', desc: 'NIC throughput and packet drops' },
                  { id: 'runningProcesses', label: 'Top Active Processes', desc: 'Database worker thread telemetry' },
                  { id: 'systemUptime', label: 'System Uptime & Reboots', desc: 'Node availability & kernel panic alarms' },
                  { id: 'loadAverage', label: '1m, 5m, 15m Load Average', desc: 'System scheduler saturation metrics' },
                ].map((item) => (
                  <div
                    key={item.id}
                    onClick={() =>
                      setMetrics((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id as keyof typeof metrics],
                      }))
                    }
                    className="p-3 rounded-xl border border-theme-border bg-theme-base/60 hover:bg-theme-base cursor-pointer transition-colors flex items-start gap-2.5"
                  >
                    <input
                      type="checkbox"
                      checked={!!metrics[item.id as keyof typeof metrics]}
                      onChange={() => {}}
                      className="mt-0.5 rounded text-blue-600 accent-blue-600 h-4 w-4"
                    />
                    <div>
                      <span className="font-semibold text-theme-text block">{item.label}</span>
                      <span className="text-[10px] text-theme-muted">{item.desc}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4: Collector Setup */}
          {step === 4 && (
            <div className="space-y-4 animate-fade-in">
              <div>
                <h3 className="text-sm font-bold text-theme-text">Install Collector Daemon on {osType}</h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Run the following one-liner on your server terminal to install and connect the eBPF agent.
                </p>
              </div>

              {/* Install command box */}
              <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-theme-text flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-blue-500">terminal</span>
                    One-Line Installation Script
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(getInstallCommand());
                      addToast('Command Copied', 'Installation command copied to clipboard.', 'info');
                    }}
                    className="text-[11px] text-blue-500 font-semibold hover:underline flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[14px]">content_copy</span>
                    <span>Copy Command</span>
                  </button>
                </div>
                <div className="p-3 rounded-lg bg-theme-card font-mono text-[11px] text-blue-400 overflow-x-auto select-all leading-relaxed border border-theme-border/60">
                  {getInstallCommand()}
                </div>
              </div>

              {/* Unique Registration Token Display */}
              <div className="p-3 rounded-xl bg-theme-base border border-theme-border flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-theme-muted uppercase font-bold tracking-wider block">
                    Node Registration Token
                  </span>
                  <span className="font-mono text-xs text-theme-text truncate max-w-sm block">
                    {agentToken}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                  Valid 24h
                </span>
              </div>

              {/* Heartbeat Status Box */}
              <div className="p-4 rounded-xl border border-theme-border bg-theme-base flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-3 h-3 rounded-full ${
                      heartbeatSimulated
                        ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.7)]'
                        : 'bg-amber-500 animate-ping'
                    }`}
                  />
                  <div>
                    <span className="font-bold text-theme-text block text-xs">
                      {heartbeatSimulated ? 'Agent Daemon Connected & Streaming' : 'Awaiting Collector Connection...'}
                    </span>
                    <span className="text-[10px] text-theme-muted">
                      {heartbeatSimulated
                        ? 'Heartbeat active: RTT 0.8ms • Kernel probes reporting'
                        : 'Listening on token socket for first telemetry heartbeat'}
                    </span>
                  </div>
                </div>

                {!heartbeatSimulated && (
                  <button
                    type="button"
                    onClick={handleSimulateHeartbeat}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs"
                  >
                    Simulate Probe
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer Controls */}
        <div className="px-6 py-3.5 border-t border-theme-border bg-theme-sidebar/50 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((prev) => Math.max(1, prev - 1))}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-theme-muted hover:text-theme-text hover:bg-theme-base transition-colors disabled:opacity-40"
          >
            Back
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-theme-muted hover:text-theme-text transition-colors"
            >
              Cancel
            </button>

            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((prev) => Math.min(4, prev + 1))}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-xs flex items-center gap-1.5"
              >
                <span>Continue</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCompleteServerRegistration}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-md shadow-emerald-500/20 transition-all flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">done_all</span>
                <span>Complete Server Onboarding</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
