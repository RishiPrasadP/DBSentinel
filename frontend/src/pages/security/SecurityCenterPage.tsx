import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';

interface SecurityFinding {
  id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  affectedDatabase: string;
  description: string;
  remediation: string;
  status: 'active' | 'remediated';
}

const mockSecurityFindings: SecurityFinding[] = [
  {
    id: 'SEC-401',
    title: 'Excessive Privileges on Service Account legacy_sync_worker',
    severity: 'high',
    category: 'Privilege Escalation',
    affectedDatabase: 'order_processing_engine',
    description: 'Account possesses SUPERUSER permission role without requiring mutual TLS or rotating credentials.',
    remediation: 'Revoke SUPERUSER and reassign to db_datareader with restricted schema access.',
    status: 'active',
  },
  {
    id: 'SEC-402',
    title: 'Abnormal Bulk Query Pattern from Client IP 198.51.100.44',
    severity: 'critical',
    category: 'Data Exfiltration Risk',
    affectedDatabase: 'customer_billing_db',
    description: 'Single client IP read 4.2M tuples across payment tables within 90 seconds outside normal business hours.',
    remediation: 'Temporarily lock billing_app_svc session and verify VPN egress logs.',
    status: 'active',
  },
  {
    id: 'SEC-403',
    title: 'Legacy Weak Hash Method Detected (md5)',
    severity: 'medium',
    category: 'Authentication Hardening',
    affectedDatabase: 'global_inventory_catalog',
    description: 'Database contains 2 user accounts utilizing deprecated password hashes.',
    remediation: 'Upgrade pg_hba.conf and database password hashing to SCRAM-SHA-256.',
    status: 'active',
  },
  {
    id: 'SEC-404',
    title: 'TLS 1.3 Strict Cipher Suites Enforced',
    severity: 'low',
    category: 'Cryptographic Compliance',
    affectedDatabase: 'All 184 Databases',
    description: 'Zero plaintext transmission detected. Strict forward secrecy active.',
    remediation: 'Routine maintenance. No action needed.',
    status: 'remediated',
  },
];

export const SecurityCenterPage: React.FC = () => {
  const [findings, setFindings] = useState<SecurityFinding[]>(mockSecurityFindings);

  const handleRemediate = (id: string) => {
    setFindings((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status: 'remediated' } : f))
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Database Security &amp; Threat Posture"
        subtitle="Exposure indicators, privilege escalations, unauthorized query bursts, and automated cipher compliance"
        badge={
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 text-xs font-semibold border border-emerald-500/30">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Security Score: 94 / 100 (Hardened)
          </span>
        }
      />

      {/* 4 Security Metric Bento Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              Public Exposure
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-healthy">
              <span className="material-symbols-outlined text-[18px]">cloud_off</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-on-surface font-bold leading-none">0 Nodes</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
              <span className="text-outline">Private VPC</span>
              <span className="text-healthy font-semibold">100% Isolated</span>
            </div>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              Failed Logins (24h)
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/12 border border-blue-500/25 flex items-center justify-center text-secondary">
              <span className="material-symbols-outlined text-[18px]">lock_clock</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-primary font-bold leading-none">18</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
              <span className="text-outline">Baseline Threshold</span>
              <span className="text-secondary font-semibold">Normal Delta</span>
            </div>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              Superuser Grants
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-warning">
              <span className="material-symbols-outlined text-[18px]">admin_panel_settings</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-warning font-bold leading-none">3 Accounts</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
              <span className="text-outline">Audit Action</span>
              <span className="text-warning font-semibold">1 Locked</span>
            </div>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="font-label-md text-xs text-on-surface-variant font-semibold uppercase tracking-wider">
              CVE Status
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-healthy">
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </div>
          </div>
          <div>
            <span className="font-metric-display text-2xl text-healthy font-bold leading-none">0 Known</span>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-outline-variant/20 font-label-xs text-[11px]">
              <span className="text-outline">Kernel &amp; Engine</span>
              <span className="text-healthy font-semibold">Fully Patched</span>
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
              Active security indicators flagged by automated eBPF audit daemons
            </p>
          </div>
          <span className="text-xs font-semibold text-secondary">
            {findings.filter((f) => f.status === 'active').length} Active Flags
          </span>
        </div>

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
                    Apply Remediation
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
      </div>
    </div>
  );
};
