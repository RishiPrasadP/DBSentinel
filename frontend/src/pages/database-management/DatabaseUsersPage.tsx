import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { mapDatabaseResponse } from '@/utils/mappers';
import { DatabaseInstance, DatabaseUser } from '@/types';
import { useToast } from '@/context/ToastContext';
import { EmptyStateCard, ErrorStateBanner, SkeletonCardGrid } from '@/components/ui/EmptyStateCard';
import {
  ModalLayout,
  ModalHeader,
  ModalFooter,
  ConfirmationDialog,
  FormField,
  FormSelect,
} from '@/components/ui';

export const DatabaseUsersPage: React.FC = () => {
  const { addToast } = useToast();
  const [databases, setDatabases] = useState<DatabaseInstance[]>([]);
  const [users, setUsers] = useState<DatabaseUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDb, setSelectedDb] = useState('All');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState<DatabaseUser | null>(null);

  // Create form state
  const [newUsername, setNewUsername] = useState('');
  const [newTargetDbId, setNewTargetDbId] = useState('');
  const [newRole, setNewRole] = useState('db_datareader');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dbRes = await apiClient.get<any[]>('/databases');
      const dbs = (Array.isArray(dbRes?.data) ? dbRes.data : []).map(mapDatabaseResponse);
      setDatabases(dbs);
      if (dbs.length > 0 && !newTargetDbId) {
        setNewTargetDbId(dbs[0].id);
      }
      const userResponses = await Promise.all(
        dbs.map((db) =>
          apiClient
            .get<any[]>(`/admin/users/${encodeURIComponent(db.id)}`)
            .then((res) =>
              (Array.isArray(res?.data) ? res.data : []).map((u) => ({
                id: u.id || `${db.id}-${u.username}`,
                database: db.name,
                engine: db.engine,
                username: u.username,
                roles: Array.isArray(u.roles) ? u.roles : [],
                privileges: Array.isArray(u.privileges) ? u.privileges : [],
                authType: u.auth_type || 'Standard',
                status: (u.status || 'active') as DatabaseUser['status'],
                lastLogin: u.last_login || '—',
              }))
            )
            .catch(() => [] as DatabaseUser[])
        )
      );
      setUsers(userResponses.flat());
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load database users.');
    } finally {
      setLoading(false);
    }
  }, [newTargetDbId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = users.filter((u) => {
    if (selectedDb !== 'All' && u.database !== selectedDb) return false;
    return true;
  });

  const toggleUserLock = (id: string) => {
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          const next = u.status === 'locked' ? 'active' : 'locked';
          addToast('Account Status Changed', `User ${u.username} is now ${next}.`, 'info');
          return { ...u, status: next };
        }
        return u;
      })
    );
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    const target = databases.find((d) => d.id === newTargetDbId);
    if (!target || !newUsername.trim()) return;
    const created: DatabaseUser = {
      id: `dbu-${Date.now().toString().slice(-4)}`,
      database: target.name,
      engine: target.engine,
      username: newUsername.trim(),
      roles: [newRole],
      privileges: newRole === 'db_datareader' ? ['SELECT'] : ['SELECT', 'INSERT', 'UPDATE'],
      authType: 'SCRAM-SHA-256',
      status: 'active',
      lastLogin: 'Never',
    };
    setUsers((prev) => [...prev, created]);
    setShowCreateModal(false);
    setNewUsername('');
    addToast('Database User Queued', `Provisioned ${created.username} on ${target.name}.`, 'success');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Database Users &amp; Access Control"
        subtitle="Inspect internal engine accounts across your registered PostgreSQL, MySQL, MongoDB, and SQL Server databases"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-blue-500/12 border border-blue-500/25 text-blue-700 dark:text-blue-400 text-xs font-semibold">
            {users.length} Discovered {users.length === 1 ? 'Account' : 'Accounts'}
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <div className="w-52">
              <FormSelect
                compact
                ariaLabel="Filter by Database"
                value={selectedDb}
                onChange={setSelectedDb}
                options={[
                  { value: 'All', label: 'All Registered Databases' },
                  ...databases.map((db) => ({
                    value: db.name,
                    label: db.name,
                  })),
                ]}
              />
            </div>
            {databases.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-3.5 py-1.5 bg-secondary text-on-secondary rounded-lg font-semibold text-xs shadow-xs hover:bg-secondary-container transition-all flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">person_add</span>
                <span>Create Database User</span>
              </button>
            )}
          </div>
        }
      />

      {error && <ErrorStateBanner message={error} onRetry={() => void loadData()} />}
      {loading ? (
        <SkeletonCardGrid count={3} />
      ) : filtered.length === 0 ? (
        <EmptyStateCard
          icon="group"
          title={databases.length === 0 ? 'No Databases Registered' : 'No Database Users Discovered'}
          description={
            databases.length === 0
              ? 'Register a database cluster first to inspect internal database users and roles.'
              : 'Internal engine user inspection returned zero accounts for your registered databases.'
          }
        />
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/40">
                  <th className="py-2.5 px-4">Database &amp; User</th>
                  <th className="py-2.5 px-3">Engine</th>
                  <th className="py-2.5 px-3">Assigned Engine Roles</th>
                  <th className="py-2.5 px-3">Privileges</th>
                  <th className="py-2.5 px-3">Auth Encryption</th>
                  <th className="py-2.5 px-3">Last Active</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {filtered.map((user) => (
                  <tr key={user.id} className="hover:bg-surface-container-low/50 transition-colors">
                    <td className="py-3 px-4 font-bold text-on-surface">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-secondary text-[18px]">
                          account_box
                        </span>
                        <span>{user.username}</span>
                      </div>
                      <span className="font-mono text-[10px] text-outline font-normal">
                        {user.database}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-on-surface-variant font-medium">
                      {user.engine}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {user.roles.map((r) => (
                          <span
                            key={r}
                            className="px-1.5 py-0.5 rounded bg-surface-container text-[10px] font-semibold text-secondary font-mono"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-on-surface font-mono text-[11px]">
                      {user.privileges.join(', ')}
                    </td>
                    <td className="py-3 px-3 font-mono text-[10px] text-outline">
                      {user.authType}
                    </td>
                    <td className="py-3 px-3 text-outline tabular-nums">
                      {user.lastLogin}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={user.status} size="sm" />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowResetModal(user)}
                          className="px-2 py-1 rounded border border-outline-variant/40 hover:bg-surface-container text-on-surface text-[11px] font-semibold"
                          title="Reset Credentials"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleUserLock(user.id)}
                          className={`px-2 py-1 rounded font-semibold text-[11px] transition-colors border ${
                            user.status === 'locked'
                              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                              : 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20'
                          }`}
                        >
                          {user.status === 'locked' ? 'Unlock' : 'Lock'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Database User Modal */}
      <ModalLayout
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        maxWidthClass="max-w-md"
        ariaLabel="Create Database Engine User"
      >
        <ModalHeader
          title="Create Database Engine User"
          subtitle="Provision an internal role inside the selected monitored database cluster"
          icon="person_add"
          onClose={() => setShowCreateModal(false)}
        />
        <form onSubmit={handleCreateUser} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            <FormField
              label="Database Username"
              required
              mono
              placeholder="e.g. app_reporting_svc"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
            />
            <FormSelect
              label="Target Database"
              value={newTargetDbId}
              onChange={setNewTargetDbId}
              options={databases.map((db) => ({
                value: db.id,
                label: `${db.name} (${db.engine})`,
              }))}
            />
            <FormSelect
              label="Assigned Role"
              value={newRole}
              onChange={setNewRole}
              options={[
                { value: 'db_datareader', label: 'db_datareader (SELECT only)' },
                { value: 'db_datawriter', label: 'db_datawriter (SELECT, INSERT, UPDATE)' },
                { value: 'pg_monitor', label: 'pg_monitor (Statistics read-only)' },
              ]}
            />
          </div>
          <ModalFooter
            rightContent={
              <>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-xs font-semibold text-theme-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs"
                >
                  Execute CREATE USER
                </button>
              </>
            }
          />
        </form>
      </ModalLayout>

      {/* Reset Password Modal */}
      <ConfirmationDialog
        isOpen={Boolean(showResetModal)}
        onClose={() => setShowResetModal(null)}
        onConfirm={() => {
          if (showResetModal) {
            addToast(
              'Password Rotated',
              `Credential rotation prepared for ${showResetModal.username}.`,
              'success'
            );
          }
          setShowResetModal(null);
        }}
        title={`Rotate Password for ${showResetModal?.username || ''}`}
        subtitle="Vault Credential Rotation"
        variant="warning"
        confirmLabel="Confirm Rotation"
        description={
          <span>
            Confirm credential rotation for database account{' '}
            <strong>{showResetModal?.username}</strong>.
          </span>
        }
      />
    </div>
  );
};
