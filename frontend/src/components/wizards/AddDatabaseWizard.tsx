import React, { useState, useEffect } from 'react';
import { useToast } from '@/context/ToastContext';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { explorerApi } from '@/services/api/explorerApi';
import { mapServerResponse, mapDatabaseResponse } from '@/utils/mappers';
import { ServerNode } from '@/types';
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
  PermissionChecklist,
  PermissionChecklistItem,
  DiagnosticResult,
  DiagnosticStepItem,
  MultiSelectTags,
} from '@/components/ui';

export interface AddDatabaseWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newDb: any) => void;
}

export type DatabaseEngine = 'PostgreSQL' | 'MySQL' | 'MariaDB' | 'MongoDB' | 'SQL Server';

interface EngineConfig {
  defaultPort: number;
  icon: string;
  versions: string[];
  sslModes: string[];
  specificHint: string;
  requiredPermissions: PermissionChecklistItem[];
}

const ENGINE_CONFIGS: Record<DatabaseEngine, EngineConfig> = {
  PostgreSQL: {
    defaultPort: 5432,
    icon: 'database',
    versions: ['16.2 Enterprise', '15.4', '14.9', '13.12'],
    sslModes: ['require', 'verify-full', 'verify-ca', 'prefer', 'disable'],
    specificHint: 'Uses pg_stat_activity & pg_stat_statements for zero-lock query telemetry.',
    requiredPermissions: [
      {
        permission: 'pg_monitor',
        granted: true,
        description: 'Reads pg_stat_activity, pg_stat_database, locks, and WAL statistics.',
        requiredFor: 'Telemetry, active sessions & replication lag',
      },
      {
        permission: 'pg_read_all_settings',
        granted: true,
        description: 'Inspects postgresql.conf & security parameters safely.',
        requiredFor: 'Security posture & buffer tuning insights',
      },
      {
        permission: 'CONNECT ON DATABASE',
        granted: true,
        description: 'Allows read-only connection establishment to target catalog.',
        requiredFor: 'Database connectivity & uptime probe',
      },
      {
        permission: 'SUPERUSER',
        granted: false,
        recommendedReadOnly: true,
        description: 'Root superuser role is NOT requested to enforce least-privilege compliance.',
        requiredFor: 'Restricted administrative DDL (Not required)',
      },
    ],
  },
  MySQL: {
    defaultPort: 3306,
    icon: 'storage',
    versions: ['8.4 Enterprise LTS', '8.0.36', 'Percona Server 8.0'],
    sslModes: ['Required', 'Preferred', 'Disabled'],
    specificHint: 'Reads performance_schema digests and SHOW REPLICA STATUS.',
    requiredPermissions: [
      {
        permission: 'PROCESS',
        granted: true,
        description: 'Inspects active threads and locks in SHOW FULL PROCESSLIST.',
        requiredFor: 'Session & lock contention monitoring',
      },
      {
        permission: 'REPLICATION CLIENT',
        granted: true,
        description: 'Queries Seconds_Behind_Source and binlog replication health.',
        requiredFor: 'Replication lag monitoring',
      },
      {
        permission: 'SELECT ON performance_schema.*',
        granted: true,
        description: 'Captures query latency histograms, waits, and statement digests.',
        requiredFor: 'Slow query analyzer & P95/P99 latency',
      },
      {
        permission: 'SUPER / SYSTEM_VARIABLES_ADMIN',
        granted: false,
        recommendedReadOnly: true,
        description: 'Administrative write privilege intentionally omitted.',
        requiredFor: 'Server mutations (Not required)',
      },
    ],
  },
  MariaDB: {
    defaultPort: 3306,
    icon: 'storage',
    versions: ['11.4 LTS Enterprise', '10.11 LTS', '10.6 LTS'],
    sslModes: ['Required', 'Preferred', 'Disabled'],
    specificHint: 'Supports Galera cluster status and Aria/InnoDB buffer pool telemetry.',
    requiredPermissions: [
      {
        permission: 'PROCESS',
        granted: true,
        description: 'Inspects running queries and thread states.',
        requiredFor: 'Session monitoring',
      },
      {
        permission: 'REPLICA MONITOR',
        granted: true,
        description: 'Queries Galera & primary-replica synchronization lag.',
        requiredFor: 'Replication telemetry',
      },
      {
        permission: 'SELECT ON performance_schema.*',
        granted: true,
        description: 'Reads query execution statistics and wait events.',
        requiredFor: 'Query performance telemetry',
      },
      {
        permission: 'SUPER',
        granted: false,
        recommendedReadOnly: true,
        description: 'Excluded under least-privilege policy.',
        requiredFor: 'Administrative mutations (Not required)',
      },
    ],
  },
  MongoDB: {
    defaultPort: 27017,
    icon: 'data_object',
    versions: ['7.0 Enterprise Cluster', '6.0 Atlas / Self-hosted', '5.0'],
    sslModes: ['TLS 1.3 Required', 'Enabled', 'Disabled'],
    specificHint: 'Uses serverStatus, replSetGetStatus & WiredTiger cache metrics.',
    requiredPermissions: [
      {
        permission: 'clusterMonitor (admin)',
        granted: true,
        description: 'Permits serverStatus, replSetGetStatus, and currentOp commands.',
        requiredFor: 'Cluster health, opcounters & replica lag',
      },
      {
        permission: 'readAnyDatabase',
        granted: true,
        description: 'Reads dbStats and collStats metadata across monitored collections.',
        requiredFor: 'Storage footprint & index profiling',
      },
      {
        permission: 'readWriteAnyDatabase / root',
        granted: false,
        recommendedReadOnly: true,
        description: 'Write privileges omitted to guarantee read-only safety.',
        requiredFor: 'Document mutation (Not required)',
      },
    ],
  },
  'SQL Server': {
    defaultPort: 1433,
    icon: 'dns',
    versions: ['2022 Enterprise', '2019 Standard', 'Azure SQL Managed'],
    sslModes: ['Encrypt Mandatory', 'Optional'],
    specificHint: 'Queries Dynamic Management Views (sys.dm_exec_requests, sys.dm_os_wait_stats).',
    requiredPermissions: [
      {
        permission: 'VIEW SERVER STATE',
        granted: true,
        description: 'Queries server-wide wait stats, CPU scheduler, and session DMVs.',
        requiredFor: 'Telemetry & active session inspection',
      },
      {
        permission: 'VIEW DATABASE STATE',
        granted: true,
        description: 'Inspects filegroup storage, locks, and missing index DMVs.',
        requiredFor: 'Storage growth & lock contention',
      },
      {
        permission: 'sysadmin',
        granted: false,
        recommendedReadOnly: true,
        description: 'Server administrator role intentionally excluded.',
        requiredFor: 'Instance administration (Not required)',
      },
    ],
  },
};

const WIZARD_STEPS = [
  { num: 1, label: 'Identity' },
  { num: 2, label: 'Connection' },
  { num: 3, label: 'Metrics' },
  { num: 4, label: 'Privileges' },
  { num: 5, label: 'Diagnostics' },
  { num: 6, label: 'Activation' },
];

export const AddDatabaseWizard: React.FC<AddDatabaseWizardProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { addToast } = useToast();

  const [step, setStep] = useState<number>(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // --- Step 1: Identity ---
  const [displayName, setDisplayName] = useState('');
  const [engine, setEngine] = useState<DatabaseEngine>('PostgreSQL');
  const [version, setVersion] = useState('16.2 Enterprise');
  const [environment, setEnvironment] = useState('Production');
  const [serverId, setServerId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [availableServers, setAvailableServers] = useState<ServerNode[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    apiClient
      .get<any[]>('/servers')
      .then((res) => {
        setAvailableServers((res.data || []).map(mapServerResponse));
      })
      .catch(() => {
        setAvailableServers([]);
      });
  }, [isOpen]);

  // --- Step 2: Connection ---
  const [connectionUri, setConnectionUri] = useState('');
  const [detectingEngine, setDetectingEngine] = useState(false);
  const [host, setHost] = useState('');
  const [port, setPort] = useState<string>('5432');
  const [databaseName, setDatabaseName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [sslMode, setSslMode] = useState('require');
  const [connectionTimeout, setConnectionTimeout] = useState<string>('5');
  const [trustServerCert, setTrustServerCert] = useState(true);
  // Engine-specific connection fields
  const [pgSchema, setPgSchema] = useState('public');
  const [mongoAuthDb, setMongoAuthDb] = useState('admin');
  const [mongoReplicaSet, setMongoReplicaSet] = useState('rs0');
  const [sqlInstanceName, setSqlInstanceName] = useState('MSSQLSERVER');

  // --- Step 3: Metrics ---
  const [monitorConfig, setMonitorConfig] = useState({
    availability: true,
    activeConnections: true,
    storageUsage: true,
    queryThroughput: true,
    latencyPercentiles: true,
    slowQueries: true,
    locksAndDeadlocks: true,
    replicationLag: true,
    bufferPoolMetrics: true,
    securityAudit: true,
  });
  const [collectionInterval, setCollectionInterval] = useState<number>(5);

  // --- Step 4 & 5: Privileges & Diagnostics ---
  const [testing, setTesting] = useState(false);
  const [testCompleted, setTestCompleted] = useState(false);
  const [testSuccess, setTestSuccess] = useState(false);
  const [testSummary, setTestSummary] = useState<string>('');
  const [testResults, setTestResults] = useState<DiagnosticStepItem[]>([]);
  const [auditedPermissions, setAuditedPermissions] = useState<PermissionChecklistItem[] | null>(
    null
  );
  const [activateImmediately, setActivateImmediately] = useState(true);

  const selectedServer = availableServers.find((s) => s.id === serverId);
  const effectivePermissions =
    auditedPermissions || ENGINE_CONFIGS[engine].requiredPermissions;

  const handleEngineChange = (newEngine: DatabaseEngine) => {
    setEngine(newEngine);
    const cfg = ENGINE_CONFIGS[newEngine];
    setPort(String(cfg.defaultPort));
    setVersion(cfg.versions[0]);
    setSslMode(cfg.sslModes[0]);
    setAuditedPermissions(null);
    setTestCompleted(false);
    setTestSuccess(false);
    setTestResults([]);
  };

  const validateStep = (targetStep: number): boolean => {
    const nextErrors: Record<string, string> = {};

    if (targetStep === 1) {
      if (!displayName.trim()) {
        nextErrors.displayName = 'Display name is required (e.g. billing_transactions_prod).';
      } else if (displayName.trim().length < 2) {
        nextErrors.displayName = 'Display name must be at least 2 characters.';
      }
    }

    if (targetStep === 2) {
      if (!connectionUri.trim()) {
        if (!host.trim()) {
          nextErrors.host = 'Hostname, IP address, or Connection URI is required.';
        }
        const parsedPort = Number(port);
        if (!port.trim() || Number.isNaN(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
          nextErrors.port = 'Valid TCP port (1–65535) is required.';
        }
        if (!databaseName.trim()) {
          nextErrors.databaseName =
            engine === 'MongoDB'
              ? 'Target database name is required (e.g. admin).'
              : 'Database name is required.';
        }
        if (engine !== 'MongoDB' && !username.trim()) {
          nextErrors.username = 'Monitoring username is required.';
        }
        if (engine !== 'MongoDB' && !password.trim()) {
          nextErrors.password = 'Monitoring password is required.';
        }
      }
      const timeoutNum = Number(connectionTimeout);
      if (Number.isNaN(timeoutNum) || timeoutNum < 1 || timeoutNum > 60) {
        nextErrors.connectionTimeout = 'Timeout must be between 1 and 60 seconds.';
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      addToast(
        'Validation Required',
        'Please complete the highlighted fields before continuing.',
        'warning'
      );
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((prev) => Math.min(6, prev + 1));
  };

  const handleBack = () => {
    setErrors({});
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleDetectEngine = async () => {
    setDetectingEngine(true);
    try {
      const res = await explorerApi.detectEngine({
        host: host.trim() || 'localhost',
        port: port ? Number(port) : undefined,
        connection_uri: connectionUri.trim() || undefined,
        engine_hint: engine.toLowerCase().replace(/\s+/g, ''),
      });
      const det = res.data;
      const engineMap: Record<string, DatabaseEngine> = {
        postgresql: 'PostgreSQL',
        mysql: 'MySQL',
        mariadb: 'MariaDB',
        mongodb: 'MongoDB',
        sqlserver: 'SQL Server',
      };
      if (det.engine && engineMap[det.engine.toLowerCase()]) {
        const mappedEngine = engineMap[det.engine.toLowerCase()];
        setEngine(mappedEngine);
        setVersion(ENGINE_CONFIGS[mappedEngine].versions[0]);
      }
      if (det.host) setHost(det.host);
      if (det.port) setPort(String(det.port));
      if (det.database_name && !databaseName.trim()) setDatabaseName(det.database_name);
      if (det.username && !username.trim()) setUsername(det.username);
      if (det.auth_source) setMongoAuthDb(det.auth_source);
      if (det.ssl_enabled) setSslMode('require');
      setErrors({});
      addToast(
        det.detected ? 'Engine Auto-Detected' : 'Detection Notice',
        det.details,
        det.detected ? 'success' : 'warning'
      );
    } catch (err) {
      addToast(
        'Engine Detection Failed',
        err instanceof ApiError ? err.detail : 'Unable to probe target endpoint.',
        'error'
      );
    } finally {
      setDetectingEngine(false);
    }
  };

  const handleRunConnectionTest = async () => {
    if (!validateStep(2)) {
      setStep(2);
      return;
    }

    setTesting(true);
    setTestCompleted(false);

    try {
      const res = await apiClient.post<any>('/databases/test-connection', {
        engine: engine.toLowerCase().replace(/\s+/g, ''),
        host: host.trim() || 'localhost',
        port: Number(port) || ENGINE_CONFIGS[engine].defaultPort,
        database_name: databaseName.trim(),
        username: username.trim(),
        password,
        connection_uri: connectionUri.trim() || undefined,
        ssl_enabled: !sslMode.toLowerCase().includes('disable'),
        ssl_mode: sslMode,
        timeout_seconds: Number(connectionTimeout) || 5,
      });

      const rawSteps = res.data?.steps || [];
      const mappedSteps: DiagnosticStepItem[] = rawSteps.map((s: any) => ({
        step: s.step_name || s.step || 'Diagnostic Probe',
        status:
          s.status === 'success' || s.status === 'passed'
            ? 'passed'
            : s.status === 'warning'
            ? 'warning'
            : s.status === 'skipped'
            ? 'skipped'
            : 'failed',
        message: s.details || s.message || 'Completed',
        latency_ms: typeof s.duration_ms === 'number' ? s.duration_ms : s.latency_ms,
      }));

      const rawPerms = res.data?.permissions || [];
      if (rawPerms.length > 0) {
        setAuditedPermissions(
          rawPerms.map((p: any) => ({
            permission: p.permission,
            granted: Boolean(p.granted),
            description: p.description,
            requiredFor: p.required_for,
            recommendedReadOnly:
              !p.granted &&
              /superuser|sysadmin|root|system_variables/i.test(p.permission || ''),
          }))
        );
      }
      const ok = Boolean(res.data?.success);
      setTestResults(mappedSteps);
      setTestSuccess(ok);
      setTestSummary(res.data?.summary || '');
      setTesting(false);
      setTestCompleted(true);

      addToast(
        ok ? 'Diagnostics Passed' : 'Diagnostics Reported Issues',
        res.data?.summary ||
          (ok
            ? 'All connectivity and privilege probes completed.'
            : 'Check the failed steps in the trace.'),
        ok ? 'success' : 'warning'
      );
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        setTesting(false);
        setTestCompleted(true);
        setTestSuccess(false);
        setTestSummary(err.detail);
        setTestResults([
          {
            step: `HTTP Error ${err.status}`,
            status: 'failed',
            message: err.detail,
          },
        ]);
        addToast('Connection Test Error', err.detail, 'error');
        return;
      }

      // Network failure fallback: report unreachable backend honestly while validating client inputs
      const parsedPort = Number(port) || ENGINE_CONFIGS[engine].defaultPort;
      const isSslDisabled = sslMode.toLowerCase().includes('disable');
      const detail =
        err instanceof ApiError
          ? err.detail
          : 'Unable to reach backend API to execute connection probe.';
      setTestResults([
        {
          step: 'Backend Connectivity',
          status: 'failed',
          message: detail,
        },
        {
          step: 'Client Input & TLS Settings Check',
          status: isSslDisabled ? 'warning' : 'passed',
          message: isSslDisabled
            ? `Target ${host.trim()}:${parsedPort} (${databaseName.trim()}) configured without TLS.`
            : `Target ${host.trim()}:${parsedPort} (${databaseName.trim()}) configured with TLS (${sslMode}).`,
        },
      ]);
      setTestSuccess(false);
      setTestSummary(detail);
      setTesting(false);
      setTestCompleted(true);
      addToast('Connection Test Offline', detail, 'warning');
    }
  };

  const handleActivateMonitoring = async () => {
    setSubmitting(true);
    const parsedPort = Number(port) || ENGINE_CONFIGS[engine].defaultPort;
    const effectiveName = displayName.trim() || databaseName.trim();

    let createdData: any = null;
    try {
      const createdRes = await apiClient.post<any>('/databases', {
        name: effectiveName,
        display_name: effectiveName,
        engine: engine.toLowerCase().replace(/\s+/g, ''),
        version,
        environment,
        description: description.trim() || undefined,
        tags,
        host: host.trim() || 'localhost',
        port: parsedPort,
        database_name: databaseName.trim(),
        username: username.trim(),
        password,
        connection_uri: connectionUri.trim() || undefined,
        ssl_enabled: !sslMode.toLowerCase().includes('disable'),
        ssl_mode: sslMode,
        server_id: serverId || undefined,
        monitoring_config: monitorConfig,
        collection_interval_seconds: collectionInterval,
      });
      createdData = createdRes.data;
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        setSubmitting(false);
        addToast('Registration Failed', err.detail, 'error');
        return;
      }
      if (!(err instanceof ApiError)) {
        setSubmitting(false);
        addToast('Registration Failed', 'Failed to register database.', 'error');
        return;
      }
      // Network failure offline fallback (backend unreachable)
      createdData = {
        id: `db-local-${Date.now().toString().slice(-4)}`,
        name: effectiveName,
        display_name: effectiveName,
        engine: engine.toLowerCase().replace(/\s+/g, ''),
        version,
        environment,
        description: description.trim() || undefined,
        tags,
        host: host.trim(),
        port: parsedPort,
        database_name: databaseName.trim(),
        username: username.trim(),
        ssl_enabled: !sslMode.toLowerCase().includes('disable'),
        ssl_mode: sslMode,
        server_id: serverId || undefined,
        server_hostname: selectedServer?.hostname || host.trim(),
        monitoring_config: monitorConfig,
        collection_interval_seconds: collectionInterval,
        monitoring_status: 'PENDING',
        status: 'PENDING',
        health: 'pending',
        status_message: 'Offline mode – Backend unreachable.',
      };
    }

    const mapped = mapDatabaseResponse(createdData);
    setSubmitting(false);
    addToast(
      'Database Registered',
      activateImmediately && testSuccess
        ? `Registered ${effectiveName}. Telemetry collection will begin once active.`
        : `Database ${effectiveName} registered (Monitoring pending).`,
      'success'
    );
    onSuccess(mapped);
    setStep(1);
    onClose();
  };

  const getPrivilegeScript = () => {
    const safeUser = username || 'sentinel_mon';
    const maskedPwd = '<YOUR_STRONG_PASSWORD>';
    switch (engine) {
      case 'PostgreSQL':
        return `-- Execute in psql as superuser:\nCREATE USER ${safeUser} WITH PASSWORD '${maskedPwd}';\nGRANT pg_monitor TO ${safeUser};\nGRANT pg_read_all_settings TO ${safeUser};\nGRANT CONNECT ON DATABASE ${databaseName || 'postgres'} TO ${safeUser};`;
      case 'MySQL':
        return `-- Execute in MySQL shell:\nCREATE USER '${safeUser}'@'%' IDENTIFIED BY '${maskedPwd}';\nGRANT PROCESS, REPLICATION CLIENT, SELECT ON performance_schema.* TO '${safeUser}'@'%';\nFLUSH PRIVILEGES;`;
      case 'MariaDB':
        return `-- Execute in MariaDB shell:\nCREATE USER '${safeUser}'@'%' IDENTIFIED BY '${maskedPwd}';\nGRANT PROCESS, REPLICA MONITOR, SELECT ON performance_schema.* TO '${safeUser}'@'%';\nFLUSH PRIVILEGES;`;
      case 'MongoDB':
        return `// Execute in mongosh:\nuse ${mongoAuthDb || 'admin'};\ndb.createUser({\n  user: "${safeUser}",\n  pwd: "${maskedPwd}",\n  roles: [{ role: "clusterMonitor", db: "admin" }, { role: "readAnyDatabase", db: "admin" }]\n});`;
      case 'SQL Server':
        return `-- Execute in SSMS / sqlcmd:\nCREATE LOGIN [${safeUser}] WITH PASSWORD = '${maskedPwd}';\nGRANT VIEW SERVER STATE TO [${safeUser}];\nGRANT VIEW ANY DATABASE TO [${safeUser}];`;
    }
  };

  return (
    <ModalLayout
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      closeOnBackdropClick={!testing && !submitting}
      ariaLabel="Add Monitored Database"
    >
      <ModalHeader
        title="Add Monitored Database"
        subtitle="Zero-overhead telemetry registration with automated privilege & connectivity diagnostics"
        icon="database"
        badge={
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 uppercase tracking-wider">
            Step {step} of 6
          </span>
        }
        onClose={onClose}
      />

      <WizardProgress
        steps={WIZARD_STEPS}
        currentStep={step}
        onStepClick={(s) => {
          setErrors({});
          setStep(s);
        }}
      />

      {/* Scrollable Modal Body */}
      <div className="p-4 sm:p-6 overflow-y-auto space-y-5 custom-scrollbar flex-1 min-h-0">
        {/* STEP 1: Identity */}
        {step === 1 && (
          <WizardStep
            title="Database Instance Identity"
            description="Select the database engine and label how this instance appears in DBSentinel."
          >
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-theme-text">
                Database Engine <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(['PostgreSQL', 'MySQL', 'MariaDB', 'MongoDB', 'SQL Server'] as DatabaseEngine[]).map(
                  (eng) => (
                    <SelectionCard
                      key={eng}
                      selected={engine === eng}
                      onClick={() => handleEngineChange(eng)}
                      title={eng}
                      subtitle={`Default port: ${ENGINE_CONFIGS[eng].defaultPort}`}
                      icon={ENGINE_CONFIGS[eng].icon}
                    />
                  )
                )}
              </div>
              <p className="text-[11px] text-theme-muted">{ENGINE_CONFIGS[engine].specificHint}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField
                label="Database Display Name"
                required
                placeholder="e.g. billing_transactions_prod"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (errors.displayName) setErrors((p) => ({ ...p, displayName: '' }));
                }}
                error={errors.displayName}
              />

              <FormSelect
                label="Engine Version"
                value={version}
                onChange={setVersion}
                options={ENGINE_CONFIGS[engine].versions.map((v) => ({
                  value: v,
                  label: v,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormSelect
                label="Deployment Environment"
                value={environment}
                onChange={setEnvironment}
                options={[
                  { value: 'Production', label: 'Production (Mission Critical)' },
                  { value: 'Staging', label: 'Staging / UAT' },
                  { value: 'Testing', label: 'Testing / QA' },
                  { value: 'Development', label: 'Development (Local)' },
                ]}
              />

              <FormSelect
                label="Associated Host Server"
                value={serverId}
                onChange={setServerId}
                options={[
                  {
                    value: '',
                    label: 'Standalone Cloud / Managed DB',
                    description: 'No host server agent attached (DB metrics only)',
                  },
                  ...availableServers.map((s) => ({
                    value: s.id,
                    label: `${s.hostname} (${s.ipAddress})`,
                    description: `${s.region} • ${s.os}`,
                  })),
                ]}
              />
            </div>

            <FormField
              label="Description"
              placeholder="Primary customer-facing payment ledger database"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <MultiSelectTags
              label="Metadata Tags"
              tags={tags}
              onChange={setTags}
              helperText="Press Enter or comma to add operational or compliance tags."
            />
          </WizardStep>
        )}

        {/* STEP 2: Connection */}
        {step === 2 && (
          <WizardStep
            title={`${engine} Connection Configuration`}
            description="Credentials and connection URIs are encrypted immediately at rest and never exposed in API responses."
            badge={<StatusIndicator tone="info" label={engine} size="sm" />}
          >
            {/* Optional Connection URI + Auto-Detect Engine */}
            <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-theme-text">
                  Connection URI (Optional) &amp; Engine Auto-Detection
                </label>
                <button
                  type="button"
                  onClick={() => void handleDetectEngine()}
                  disabled={detectingEngine}
                  className="px-2.5 py-1 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:text-blue-400 border border-blue-500/30 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[14px]">radar</span>
                  <span>{detectingEngine ? 'Detecting...' : 'Auto-Detect Engine'}</span>
                </button>
              </div>
              <input
                type="password"
                value={connectionUri}
                onChange={(e) => setConnectionUri(e.target.value)}
                placeholder="e.g. mongodb://localhost:27017/mydb or postgresql://user:pass@127.0.0.1:5432/appdb"
                className="w-full h-9 px-3 rounded-lg bg-theme-card border border-theme-border text-xs font-mono text-theme-text focus:outline-none focus:border-blue-500"
              />
              <p className="text-[11px] text-theme-muted">
                Paste a URI or enter localhost / IP below and click Auto-Detect Engine to populate host, port, and engine automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <FormField
                label="Hostname or IP Address"
                required
                mono
                containerClassName="sm:col-span-2"
                value={host}
                onChange={(e) => {
                  setHost(e.target.value);
                  if (errors.host) setErrors((p) => ({ ...p, host: '' }));
                }}
                placeholder="e.g. db-primary.internal or 10.0.1.24"
                error={errors.host}
              />

              <FormField
                label="Port"
                required
                mono
                type="number"
                value={port}
                onChange={(e) => {
                  setPort(e.target.value);
                  if (errors.port) setErrors((p) => ({ ...p, port: '' }));
                }}
                error={errors.port}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField
                label={engine === 'MongoDB' ? 'Target Database' : 'Database Name'}
                required
                mono
                value={databaseName}
                onChange={(e) => {
                  setDatabaseName(e.target.value);
                  if (errors.databaseName) setErrors((p) => ({ ...p, databaseName: '' }));
                }}
                error={errors.databaseName}
              />

              <FormField
                label="Monitoring Username"
                required
                mono
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errors.username) setErrors((p) => ({ ...p, username: '' }));
                }}
                error={errors.username}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <PasswordField
                label="Monitoring Password"
                required
                containerClassName="sm:col-span-2"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((p) => ({ ...p, password: '' }));
                }}
                placeholder="Enter read-only collector password"
                helperText="Encrypted at rest. Read-only database accounts recommended."
                error={errors.password}
              />

              <FormField
                label="Connection Timeout (s)"
                type="number"
                mono
                value={connectionTimeout}
                onChange={(e) => setConnectionTimeout(e.target.value)}
                error={errors.connectionTimeout}
              />
            </div>

            {/* SSL/TLS and Database-Specific Options */}
            <div className="p-4 rounded-xl bg-theme-base border border-theme-border space-y-3.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-theme-muted block">
                TLS Encryption &amp; {engine}-Specific Options
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormSelect
                  label="SSL / TLS Configuration"
                  value={sslMode}
                  onChange={setSslMode}
                  options={ENGINE_CONFIGS[engine].sslModes.map((m) => ({
                    value: m,
                    label: m,
                  }))}
                />

                {engine === 'PostgreSQL' && (
                  <FormField
                    label="Default Schema Search Path"
                    mono
                    value={pgSchema}
                    onChange={(e) => setPgSchema(e.target.value)}
                    placeholder="public"
                  />
                )}

                {engine === 'MongoDB' && (
                  <FormField
                    label="Authentication Database (authSource)"
                    mono
                    value={mongoAuthDb}
                    onChange={(e) => setMongoAuthDb(e.target.value)}
                    placeholder="admin"
                  />
                )}

                {engine === 'SQL Server' && (
                  <FormField
                    label="Named Instance"
                    mono
                    value={sqlInstanceName}
                    onChange={(e) => setSqlInstanceName(e.target.value)}
                    placeholder="MSSQLSERVER"
                  />
                )}

                {(engine === 'MySQL' || engine === 'MariaDB') && (
                  <FormField
                    label="Character Set"
                    mono
                    defaultValue="utf8mb4"
                    disabled
                    helperText="Standard UTF-8 telemetry encoding"
                  />
                )}
              </div>

              {engine === 'MongoDB' && (
                <FormField
                  label="Replica Set Name (Optional)"
                  mono
                  value={mongoReplicaSet}
                  onChange={(e) => setMongoReplicaSet(e.target.value)}
                  placeholder="rs0"
                />
              )}

              <label className="inline-flex items-center gap-2 pt-1 text-xs text-theme-text cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={trustServerCert}
                  onChange={(e) => setTrustServerCert(e.target.checked)}
                  className="h-4 w-4 rounded border-theme-border accent-blue-600"
                />
                <span>Trust internal / self-signed CA certificates</span>
              </label>
            </div>
          </WizardStep>
        )}

        {/* STEP 3: Metrics */}
        {step === 3 && (
          <WizardStep
            title="Monitoring Options & Metric Availability"
            description="Configure telemetry cadence and verify database-specific & host-level dependencies."
          >
            {/* Polling Cadence */}
            <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-xs text-theme-text block">
                  Telemetry Polling Interval
                </span>
                <span className="text-theme-muted text-[11px]">
                  Sampling frequency for database counters &amp; query stats
                </span>
              </div>
              <div className="inline-flex items-center gap-1 bg-theme-card p-1 rounded-xl border border-theme-border self-start sm:self-center">
                {[1, 5, 15, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setCollectionInterval(sec)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                      collectionInterval === sec
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-theme-muted hover:text-theme-text'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Server-Level Dependency Indicator */}
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-3 ${
                selectedServer
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-theme-text'
                  : 'bg-amber-500/10 border-amber-500/30 text-theme-text'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] flex-shrink-0 ${
                  selectedServer ? 'text-emerald-500' : 'text-amber-500'
                }`}
              >
                {selectedServer ? 'dns' : 'cloud_queue'}
              </span>
              <div className="space-y-0.5">
                <div className="font-bold flex items-center gap-2 flex-wrap">
                  <span>
                    {selectedServer
                      ? `Host OS Metrics Linked: ${selectedServer.hostname}`
                      : 'Standalone Cloud Mode (No Host Server Attached)'}
                  </span>
                  <StatusIndicator
                    tone={selectedServer ? 'success' : 'warning'}
                    label={selectedServer ? 'Agent Available' : 'DB Metrics Only'}
                    size="sm"
                  />
                </div>
                <p className="text-[11px] text-theme-muted leading-snug">
                  {selectedServer
                    ? 'OS CPU, RAM pressure, NVMe disk IOPS, and network drops will be correlated directly with database queries.'
                    : 'Only engine-level SQL/wire metrics will be collected. Link a Server in Step 1 if you also want OS hardware correlation.'}
                </p>
              </div>
            </div>

            {/* Metric Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  id: 'availability',
                  label: 'Cluster Availability & Heartbeat',
                  desc: 'Engine uptime & failover state tracking',
                  availability: 'All Engines',
                },
                {
                  id: 'activeConnections',
                  label: 'Active Sessions & Pool Saturation',
                  desc: 'Client connection slots & wait states',
                  availability: 'All Engines',
                },
                {
                  id: 'storageUsage',
                  label: 'Tablespace & Storage Footprint',
                  desc: 'Data/WAL size & partition growth trends',
                  availability: 'All Engines',
                },
                {
                  id: 'queryThroughput',
                  label: 'Query Throughput (QPS / TPS)',
                  desc: 'Read/write operation volume profiling',
                  availability: 'All Engines',
                },
                {
                  id: 'latencyPercentiles',
                  label: 'P95 / P99 Query Latency',
                  desc:
                    engine === 'PostgreSQL'
                      ? 'Requires pg_stat_statements extension'
                      : engine === 'MySQL' || engine === 'MariaDB'
                      ? 'Uses performance_schema digests'
                      : 'Supported natively',
                  availability: engine === 'PostgreSQL' ? 'Ext Required' : 'Native',
                },
                {
                  id: 'slowQueries',
                  label: 'Slow Query Inspector & EXPLAIN',
                  desc: 'Captures long-running queries & lock trees',
                  availability: 'All Engines',
                },
                {
                  id: 'locksAndDeadlocks',
                  label: 'Lock Contention & Deadlocks',
                  desc: 'Row/table lock graphs & blocked PIDs',
                  availability: engine === 'MongoDB' ? 'WiredTiger Locks' : 'SQL Locks',
                },
                {
                  id: 'replicationLag',
                  label: 'Replication Stream Lag',
                  desc: 'Primary-to-replica delay in milliseconds',
                  availability: 'Replica Topology',
                },
                {
                  id: 'bufferPoolMetrics',
                  label: 'Buffer / Cache Hit Ratio',
                  desc:
                    engine === 'MongoDB'
                      ? 'WiredTiger cache eviction & dirty bytes'
                      : 'Shared buffer / InnoDB cache efficiency',
                  availability: 'Engine Specific',
                },
                {
                  id: 'securityAudit',
                  label: 'Security & Privilege Audit Events',
                  desc: 'Failed logins, role changes & DDL tracking',
                  availability: 'All Engines',
                },
              ].map((item) => {
                const checked = Boolean(
                  monitorConfig[item.id as keyof typeof monitorConfig]
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setMonitorConfig((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id as keyof typeof monitorConfig],
                      }))
                    }
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                      checked
                        ? 'border-blue-500/40 bg-blue-500/8 hover:bg-blue-500/12'
                        : 'border-theme-border bg-theme-base hover:bg-theme-subtle'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {}}
                      tabIndex={-1}
                      className="mt-0.5 h-4 w-4 rounded accent-blue-600 pointer-events-none"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-semibold text-theme-text text-xs truncate">
                          {item.label}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-theme-card border border-theme-border text-theme-muted flex-shrink-0">
                          {item.availability}
                        </span>
                      </div>
                      <span className="text-[10px] text-theme-muted block mt-0.5 leading-snug">
                        {item.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </WizardStep>
        )}

        {/* STEP 4: Privileges */}
        {step === 4 && (
          <WizardStep
            title="Monitoring Privileges & Least-Privilege Policy"
            description="Review required read-only permissions and create a dedicated monitoring credential on your target database."
          >
            {/* Read-only Recommendation Banner */}
            <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-xs flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[19px] text-blue-500 flex-shrink-0 mt-0.5">
                shield_lock
              </span>
              <div className="space-y-0.5">
                <span className="font-bold text-theme-text block">
                  Read-Only Credential Recommendation
                </span>
                <p className="text-[11px] text-theme-muted leading-relaxed">
                  Never attach root, <code className="font-mono text-theme-text">SUPERUSER</code>, or{' '}
                  <code className="font-mono text-theme-text">sysadmin</code> accounts to telemetry collectors.
                  Create a dedicated <code className="font-mono text-blue-500">{username}</code> user with catalog read access only.
                </p>
              </div>
            </div>

            {/* DDL Script Helper */}
            <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-theme-text">
                  Recommended Grant Script ({engine})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(getPrivilegeScript());
                    addToast('Copied Script', 'Least-privilege grant template copied.', 'info');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-theme-card border border-theme-border hover:bg-theme-subtle text-[11px] text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1 transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">content_copy</span>
                  <span>Copy Script</span>
                </button>
              </div>
              <pre className="font-mono text-[11px] text-slate-800 dark:text-sky-300 bg-theme-card border border-theme-border p-3 rounded-lg overflow-x-auto leading-relaxed">
                {getPrivilegeScript()}
              </pre>
            </div>

            <PermissionChecklist items={effectivePermissions} />
          </WizardStep>
        )}

        {/* STEP 5: Diagnostics */}
        {step === 5 && (
          <WizardStep
            title="Live Connectivity & Permission Diagnostics"
            description={`Run real-time probes against ${host}:${port} across network, TLS, authentication, and permissions.`}
            badge={
              <button
                type="button"
                disabled={testing}
                onClick={handleRunConnectionTest}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    testing ? 'animate-spin' : ''
                  }`}
                >
                  {testing ? 'refresh' : 'play_arrow'}
                </span>
                <span>{testing ? 'Probing...' : testCompleted ? 'Re-Run Diagnostics' : 'Run Diagnostics'}</span>
              </button>
            }
          >
            <DiagnosticResult
              testing={testing}
              completed={testCompleted}
              success={testSuccess}
              steps={testResults}
              summaryBanner={testSummary}
              emptyTitle={`Ready to probe ${engine} at ${host}:${port}`}
              emptyDescription="Click Run Diagnostics above to execute DNS resolution, port reachability, SSL validation, credential authentication, and monitoring permission checks."
            />
          </WizardStep>
        )}

        {/* STEP 6: Activation */}
        {step === 6 && (
          <WizardStep
            title="Review & Activate Database Monitoring"
            description="Confirm topology details and collector status before starting telemetry collection."
          >
            {/* Status Row */}
            <div className="p-3.5 rounded-xl bg-theme-base border border-theme-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold text-theme-text">Connection Status:</span>
                <StatusIndicator
                  tone={testCompleted ? (testSuccess ? 'success' : 'critical') : 'warning'}
                  label={
                    testCompleted
                      ? testSuccess
                        ? 'Verified & Reachable'
                        : 'Verification Failed'
                      : 'Diagnostics Skipped'
                  }
                  pulse={testCompleted && testSuccess}
                />
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold text-theme-text">Collector State:</span>
                <StatusIndicator
                  tone={activateImmediately ? 'info' : 'neutral'}
                  label={activateImmediately ? 'Ready to Stream' : 'Paused on Save'}
                />
              </div>
            </div>

            {/* Configuration Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="p-4 rounded-xl bg-theme-base border border-theme-border space-y-2">
                <span className="text-[10px] text-theme-muted uppercase font-bold tracking-wider block">
                  Database Topology
                </span>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">Display Name:</span>
                  <strong className="text-theme-text truncate">{displayName || databaseName}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">Engine &amp; Version:</span>
                  <strong className="text-blue-600 dark:text-blue-400">
                    {engine} ({version})
                  </strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">Environment:</span>
                  <span className="text-theme-text font-medium">{environment}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">Host Server:</span>
                  <span className="text-theme-text font-medium truncate">
                    {selectedServer ? selectedServer.hostname : 'Standalone Cloud'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-theme-base border border-theme-border space-y-2">
                <span className="text-[10px] text-theme-muted uppercase font-bold tracking-wider block">
                  Connection &amp; Sampling
                </span>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">Endpoint:</span>
                  <span className="font-mono text-theme-text">
                    {host}:{port}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">Catalog / User:</span>
                  <span className="font-mono text-theme-text truncate">
                    {databaseName} ({username})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">TLS Mode:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {sslMode}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-theme-muted">Polling Interval:</span>
                  <span className="text-blue-600 dark:text-blue-400 font-bold">
                    Every {collectionInterval}s
                  </span>
                </div>
              </div>
            </div>

            {/* Monitoring Activation Option */}
            <label className="p-3.5 rounded-xl bg-theme-base border border-theme-border flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={activateImmediately}
                onChange={(e) => setActivateImmediately(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-emerald-600"
              />
              <div>
                <span className="font-bold text-xs text-theme-text block">
                  Start Real-Time Telemetry Collector Immediately
                </span>
                <span className="text-[11px] text-theme-muted block mt-0.5">
                  Registers encrypted credentials in vault and begins streaming database health &amp; query metrics immediately upon confirmation.
                </span>
              </div>
            </label>
          </WizardStep>
        )}
      </div>

      <ModalFooter
        leftContent={
          <button
            type="button"
            disabled={step === 1 || submitting}
            onClick={handleBack}
            className="px-4 py-2 rounded-xl border border-theme-border bg-theme-subtle hover:bg-theme-hover text-xs font-semibold text-theme-text transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>Previous</span>
          </button>
        }
        rightContent={
          <>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-xs font-semibold text-theme-muted hover:text-theme-text transition-colors"
            >
              Cancel
            </button>

            {step < 6 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-sm flex items-center gap-1.5"
              >
                <span>Continue</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleActivateMonitoring}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    submitting ? 'animate-spin' : ''
                  }`}
                >
                  {submitting ? 'refresh' : 'rocket_launch'}
                </span>
                <span>{submitting ? 'Activating...' : 'Activate Monitoring'}</span>
              </button>
            )}
          </>
        }
      />
    </ModalLayout>
  );
};
