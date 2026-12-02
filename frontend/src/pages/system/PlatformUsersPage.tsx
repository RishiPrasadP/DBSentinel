import React, { useState, useEffect } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  ModalLayout,
  ModalHeader,
  ModalFooter,
  FormField,
  FormSelect,
} from '@/components/ui';

interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: 'active' | 'suspended';
  mfa: boolean;
  lastLogin: string;
}

export const PlatformUsersPage: React.FC = () => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Database Admin');

  useEffect(() => {
    if (user) {
      setUsers([
        {
          id: user.id,
          name: user.fullName || user.email,
          email: user.email,
          role: user.role || 'Workspace Owner',
          status: 'active',
          mfa: false,
          lastLogin: 'Current Session',
        },
      ]);
    } else {
      setUsers([]);
    }
  }, [user]);

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const newUser: PlatformUser = {
      id: `pusr-${Date.now().toString().slice(-4)}`,
      name: inviteEmail.split('@')[0],
      email: inviteEmail.trim(),
      role: inviteRole,
      status: 'active',
      mfa: false,
      lastLogin: 'Invited (Pending)',
    };
    setUsers((prev) => [...prev, newUser]);
    setShowInviteModal(false);
    setInviteEmail('');
    addToast('Invitation Queued', `Recorded workspace invite for ${newUser.email}.`, 'info');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Console Administrators"
        subtitle="Manage team members with authorized access to your DBSentinel workspace"
        badge={
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
            {users.length} Console {users.length === 1 ? 'User' : 'Users'}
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
                        {(u.name || 'U').charAt(0).toUpperCase()}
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
                      <span className="text-theme-muted font-semibold flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">shield</span> Standard Auth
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

      <ModalLayout
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        maxWidthClass="max-w-md"
        ariaLabel="Invite Platform User"
      >
        <ModalHeader
          title="Invite Platform User"
          subtitle="Send an invitation to collaborate in this workspace"
          icon="person_add"
          onClose={() => setShowInviteModal(false)}
        />
        <form onSubmit={handleInvite} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            <FormField
              label="Corporate Email"
              required
              type="email"
              placeholder="e.g. colleague@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
            <FormSelect
              label="Platform Role"
              value={inviteRole}
              onChange={setInviteRole}
              options={[
                { value: 'Super Admin', label: 'Super Admin' },
                { value: 'Database Admin', label: 'Database Admin' },
                { value: 'Security Analyst', label: 'Security Analyst' },
                { value: 'Monitoring Analyst', label: 'Monitoring Analyst' },
                { value: 'Viewer', label: 'Viewer' },
              ]}
            />
          </div>
          <ModalFooter
            rightContent={
              <>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 rounded-xl border border-theme-border hover:bg-theme-subtle text-xs font-semibold text-theme-text"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs"
                >
                  Send Invitation
                </button>
              </>
            }
          />
        </form>
      </ModalLayout>
    </div>
  );
};
