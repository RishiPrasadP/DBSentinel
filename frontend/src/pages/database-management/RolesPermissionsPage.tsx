import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';

interface PermissionRow {
  permission: string;
  category: string;
  superAdmin: boolean;
  dbAdmin: boolean;
  securityAnalyst: boolean;
  monitoringAnalyst: boolean;
  viewer: boolean;
}

const platformPermissions: PermissionRow[] = [
  { permission: 'Manage Clusters & Register Servers', category: 'Infrastructure', superAdmin: true, dbAdmin: false, securityAnalyst: false, monitoringAnalyst: false, viewer: false },
  { permission: 'Kill Blocked Query Sessions', category: 'Operations', superAdmin: true, dbAdmin: true, securityAnalyst: false, monitoringAnalyst: false, viewer: false },
  { permission: 'Acknowledge & Triage P1 Alerts', category: 'Incident Response', superAdmin: true, dbAdmin: true, securityAnalyst: true, monitoringAnalyst: true, viewer: false },
  { permission: 'Inspect DDL Schema Diff Traces', category: 'Schema Governance', superAdmin: true, dbAdmin: true, securityAnalyst: true, monitoringAnalyst: true, viewer: true },
  { permission: 'Audit Privileged Account Escalations', category: 'Security Compliance', superAdmin: true, dbAdmin: false, securityAnalyst: true, monitoringAnalyst: false, viewer: false },
  { permission: 'Invite Platform Console Admins', category: 'Administration', superAdmin: true, dbAdmin: false, securityAnalyst: false, monitoringAnalyst: false, viewer: false },
];

export const RolesPermissionsPage: React.FC = () => {
  const [activeDomain, setActiveDomain] = useState<'platform' | 'engine'>('platform');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles &amp; Permissions Governance"
        subtitle="Separate database engine permissions from DBSentinel platform console access roles"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-secondary text-xs font-semibold">
            Strict Zero-Trust RBAC
          </span>
        }
      />

      {/* Domain Switcher */}
      <div className="flex border-b border-outline-variant/30 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveDomain('platform')}
          className={`px-5 py-3 border-b-2 transition-colors flex items-center gap-2 ${
            activeDomain === 'platform'
              ? 'border-secondary text-secondary font-bold'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">admin_panel_settings</span>
          <span>DBSentinel Platform Console Roles</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveDomain('engine')}
          className={`px-5 py-3 border-b-2 transition-colors flex items-center gap-2 ${
            activeDomain === 'engine'
              ? 'border-secondary text-secondary font-bold'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">database</span>
          <span>Monitored Database Engine Roles (PostgreSQL, MySQL, Mongo)</span>
        </button>
      </div>

      {activeDomain === 'platform' ? (
        <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-outline-variant/30 bg-surface-container-low/40">
            <h2 className="font-headline-md text-sm font-bold text-on-surface">
              Platform RBAC Permissions Matrix
            </h2>
            <p className="font-body-sm text-[11px] text-on-surface-variant">
              Defines capabilities for human operators logging into DBSentinel web console
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/30">
                  <th className="py-2.5 px-4">Permission Name &amp; Domain</th>
                  <th className="py-2.5 px-3 text-center">Super Admin</th>
                  <th className="py-2.5 px-3 text-center">DB Admin</th>
                  <th className="py-2.5 px-3 text-center">Security Analyst</th>
                  <th className="py-2.5 px-3 text-center">Monitoring Analyst</th>
                  <th className="py-2.5 px-3 text-center">Viewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {platformPermissions.map((row, idx) => (
                  <tr key={idx} className="hover:bg-surface-container-low/40 transition-colors">
                    <td className="py-3 px-4 font-medium text-on-surface">
                      <div>{row.permission}</div>
                      <span className="text-[10px] text-outline font-semibold uppercase">{row.category}</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {row.superAdmin ? (
                        <span className="material-symbols-outlined text-[18px] text-healthy">check_circle</span>
                      ) : (
                        <span className="text-outline text-lg">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {row.dbAdmin ? (
                        <span className="material-symbols-outlined text-[18px] text-healthy">check_circle</span>
                      ) : (
                        <span className="text-outline text-lg">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {row.securityAnalyst ? (
                        <span className="material-symbols-outlined text-[18px] text-healthy">check_circle</span>
                      ) : (
                        <span className="text-outline text-lg">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {row.monitoringAnalyst ? (
                        <span className="material-symbols-outlined text-[18px] text-healthy">check_circle</span>
                      ) : (
                        <span className="text-outline text-lg">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {row.viewer ? (
                        <span className="material-symbols-outlined text-[18px] text-healthy">check_circle</span>
                      ) : (
                        <span className="text-outline text-lg">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs space-y-3">
            <h3 className="font-headline-md text-sm font-bold text-on-surface">
              PostgreSQL Engine Roles
            </h3>
            <div className="p-3 bg-surface-container-low rounded-lg space-y-1">
              <span className="font-bold text-secondary font-mono">pg_monitor</span>
              <p className="text-on-surface-variant">Read-only monitoring views (pg_stat_database, pg_stat_activity).</p>
            </div>
            <div className="p-3 bg-surface-container-low rounded-lg space-y-1">
              <span className="font-bold text-primary font-mono">db_datareader</span>
              <p className="text-on-surface-variant">SELECT privileges across public and partitioned reporting schemas.</p>
            </div>
            <div className="p-3 bg-surface-container-low rounded-lg space-y-1">
              <span className="font-bold text-error font-mono">rds_superuser (Sensitive)</span>
              <p className="text-on-surface-variant">Administrative maintenance role. Triggers audit alerts when invoked.</p>
            </div>
          </div>

          <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/40 shadow-xs space-y-3">
            <h3 className="font-headline-md text-sm font-bold text-on-surface">
              MySQL &amp; MongoDB Roles
            </h3>
            <div className="p-3 bg-surface-container-low rounded-lg space-y-1">
              <span className="font-bold text-secondary font-mono">PROCESS, REPLICATION CLIENT</span>
              <p className="text-on-surface-variant">MySQL global privileges required for replication lag inspection.</p>
            </div>
            <div className="p-3 bg-surface-container-low rounded-lg space-y-1">
              <span className="font-bold text-primary font-mono">clusterMonitor</span>
              <p className="text-on-surface-variant">MongoDB role granting read-only sharded cluster telemetry.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
