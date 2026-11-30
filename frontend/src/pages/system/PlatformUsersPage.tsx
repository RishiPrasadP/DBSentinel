import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';

interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: 'active' | 'suspended';
  mfa: boolean;
  lastLogin: string;
}

const mockPlatformUsers: PlatformUser[] = [
  {
    id: 'pusr-1',
    name: 'Dr. Sarah Jenkins',
    email: 's.jenkins@sentinel.internal',
    role: 'Super Admin',
    status: 'active',
    mfa: true,
    lastLogin: 'Just now',
  },
  {
    id: 'pusr-2',
    name: 'Alex Rivera',
    email: 'a.rivera@sentinel.internal',
    role: 'Database Admin',
    status: 'active',
    mfa: true,
    lastLogin: '45 mins ago',
  },
  {
    id: 'pusr-3',
    name: 'David Kim',
    email: 'd.kim@sentinel.internal',
    role: 'Security Analyst',
    status: 'active',
    mfa: true,
    lastLogin: '2 hours ago',
  },
  {
    id: 'pusr-4',
    name: 'Elena Rostova',
    email: 'e.rostova@sentinel.internal',
    role: 'Monitoring Analyst',
    status: 'active',
    mfa: false,
    lastLogin: 'Yesterday',
  },
];

export const PlatformUsersPage: React.FC = () => {
  const [users, setUsers] = useState<PlatformUser[]>(mockPlatformUsers);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Database Admin');

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const newUser: PlatformUser = {
      id: `pusr-${Date.now().toString().slice(-4)}`,
      name: inviteEmail.split('@')[0],
      email: inviteEmail,
      role: inviteRole,
      status: 'active',
      mfa: false,
      lastLogin: 'Invited (Pending)',
    };
    setUsers([...users, newUser]);
    setShowInviteModal(false);
    setInviteEmail('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Console Administrators"
        subtitle="Manage human team members with authorized access to DBSentinel Console (Strict invitation-only model)"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
            {users.length} Console Admins
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-secondary text-on-secondary rounded-lg font-title-sm text-xs font-semibold shadow-xs hover:bg-secondary-container transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">person_add</span>
            Invite Platform User
          </button>
        }
      />

      <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-outline-variant/30 text-outline uppercase tracking-wider font-semibold text-[11px] bg-surface-container-low/40">
                <th className="py-2.5 px-4">Administrator Name</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Assigned Role</th>
                <th className="py-2.5 px-4">Hardware MFA</th>
                <th className="py-2.5 px-4">Last Console Login</th>
                <th className="py-2.5 px-4 text-right">Account Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-surface-container-low/50 transition-colors">
                  <td className="py-3 px-4 font-bold text-on-surface">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-secondary-container text-white flex items-center justify-center font-bold text-[10px]">
                        {u.name.charAt(0)}
                      </div>
                      <span>{u.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-on-surface-variant font-mono">{u.email}</td>
                  <td className="py-3 px-4 font-semibold text-secondary">{u.role}</td>
                  <td className="py-3 px-4">
                    {u.mfa ? (
                      <span className="text-healthy font-semibold flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">check_circle</span> Enforced
                      </span>
                    ) : (
                      <span className="text-warning font-semibold flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">warning</span> Optional
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-outline tabular-nums">{u.lastLogin}</td>
                  <td className="py-3 px-4 text-right">
                    <StatusBadge status={u.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant/40 rounded-2xl shadow-xl p-6">
            <h3 className="font-headline-md text-base font-bold text-on-surface mb-2">
              Invite Platform User
            </h3>
            <p className="text-xs text-on-surface-variant mb-4">
              An encrypted one-time invitation link will be sent to the provided address.
            </p>
            <form onSubmit={handleInvite} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold mb-1">Corporate Email</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. colleague@sentinel.internal"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/50 text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Platform Role</label>
                <select
                  aria-label="Platform Role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/50 text-xs"
                >
                  <option value="Super Admin">Super Admin</option>
                  <option value="Database Admin">Database Admin</option>
                  <option value="Security Analyst">Security Analyst</option>
                  <option value="Monitoring Analyst">Monitoring Analyst</option>
                  <option value="Viewer">Viewer</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant/50 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-secondary text-on-secondary font-semibold text-xs shadow-xs"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
