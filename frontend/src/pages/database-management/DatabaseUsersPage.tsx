import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { mockDatabaseUsers } from '@/services/mock/mockData';
import { DatabaseUser } from '@/types';
import { useToast } from '@/context/ToastContext';

export const DatabaseUsersPage: React.FC = () => {
  const { addToast } = useToast();
  const [users, setUsers] = useState<DatabaseUser[]>(mockDatabaseUsers);
  const [selectedDb, setSelectedDb] = useState('All');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState<DatabaseUser | null>(null);

  // Create form state
  const [newUsername, setNewUsername] = useState('');
  const [newTargetDb, setNewTargetDb] = useState('customer_billing_db');
  const [newRole, setNewRole] = useState('db_datareader');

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
    const created: DatabaseUser = {
      id: `dbu-${Date.now().toString().slice(-4)}`,
      database: newTargetDb,
      engine: 'PostgreSQL',
      username: newUsername || `app_svc_${users.length + 1}`,
      roles: [newRole],
      privileges: newRole === 'db_datareader' ? ['SELECT'] : ['SELECT', 'INSERT', 'UPDATE'],
      authType: 'SCRAM-SHA-256',
      status: 'active',
      lastLogin: 'Never',
    };
    setUsers([...users, created]);
    setShowCreateModal(false);
    setNewUsername('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Database Users &amp; Access Control"
        subtitle="Manage internal accounts inside monitored PostgreSQL, MySQL, MongoDB, and SQL Server databases"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
            Monitored Database Users (Internal Engine)
          </span>
        }
        actions={
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by Database"
              value={selectedDb}
              onChange={(e) => setSelectedDb(e.target.value)}
              className="bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-1.5 text-xs text-on-surface"
            >
              <option value="All">All Monitored Databases</option>
              <option value="customer_billing_db">customer_billing_db</option>
              <option value="global_inventory_catalog">global_inventory_catalog</option>
              <option value="order_processing_engine">order_processing_engine</option>
            </select>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-3.5 py-1.5 bg-secondary text-on-secondary rounded-lg font-semibold text-xs shadow-xs hover:bg-secondary-container transition-all flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">person_add</span>
              <span>Create Database User</span>
            </button>
          </div>
        }
      />

      {/* Users Table */}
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
                        className={`px-2 py-1 rounded font-semibold text-[11px] transition-colors ${
                          user.status === 'locked'
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-700 hover:bg-red-100'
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

      {/* Create Database User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-xl p-6 text-xs">
            <h3 className="font-headline-md text-base font-bold text-on-surface mb-1">
              Create Database Engine User
            </h3>
            <p className="text-on-surface-variant mb-4">
              Provision an internal role inside the selected monitored database cluster.
            </p>

            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Database Username</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. app_reporting_svc"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/40 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Target Database</label>
                <select
                  aria-label="Target Database"
                  value={newTargetDb}
                  onChange={(e) => setNewTargetDb(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/40"
                >
                  <option value="customer_billing_db">customer_billing_db (PostgreSQL)</option>
                  <option value="global_inventory_catalog">global_inventory_catalog (MySQL)</option>
                  <option value="order_processing_engine">order_processing_engine (PostgreSQL)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Assigned Role</label>
                <select
                  aria-label="Assigned Role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/40"
                >
                  <option value="db_datareader">db_datareader (SELECT only)</option>
                  <option value="db_datawriter">db_datawriter (SELECT, INSERT, UPDATE)</option>
                  <option value="pg_monitor">pg_monitor (Statistics read-only)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-outline-variant/50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-secondary text-on-secondary font-semibold shadow-xs hover:bg-secondary-container"
                >
                  Execute CREATE USER
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-xl p-6 text-xs">
            <h3 className="font-headline-md text-base font-bold text-on-surface mb-2">
              Rotate Password for {showResetModal.username}
            </h3>
            <p className="text-on-surface-variant mb-4">
              A cryptographically random SCRAM-SHA-256 secret will be generated and dispatched securely to your vault.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetModal(null)}
                className="px-3 py-1.5 rounded-lg border border-outline-variant/50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  addToast('Password Rotated', `Generated high-entropy credentials for ${showResetModal.username} and stored in vault.`, 'success');
                  setShowResetModal(null);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold text-xs shadow-xs hover:bg-blue-700 transition-colors"
              >
                Confirm Rotation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
