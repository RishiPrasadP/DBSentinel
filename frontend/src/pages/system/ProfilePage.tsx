import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { currentUser } from '@/services/mock/mockData';
import { useToast } from '@/context/ToastContext';

interface UserSession {
  id: string;
  ip: string;
  device: string;
  location: string;
  lastActive: string;
  current: boolean;
}

const mockSessions: UserSession[] = [
  {
    id: 'sess-01',
    ip: '10.142.18.5',
    device: 'MacBook Pro (Chrome 131, macOS 15.1)',
    location: 'Headquarters (VPN Private Net)',
    lastActive: 'Active Now',
    current: true,
  },
  {
    id: 'sess-02',
    ip: '198.51.100.12',
    device: 'iPad Pro (Mobile Safari 18)',
    location: 'Frankfurt, DE (Remote Triage)',
    lastActive: '3 hours ago',
    current: false,
  },
];

export const ProfilePage: React.FC = () => {
  const { addToast } = useToast();
  const [sessions, setSessions] = useState<UserSession[]>(mockSessions);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      addToast('Validation Error', 'New password and confirmation do not match.', 'error');
      return;
    }
    setPasswordSuccess(true);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    addToast('Credentials Updated', 'Your administrative password was rotated successfully.', 'success');
    setTimeout(() => setPasswordSuccess(false), 3000);
  };

  const handleRevokeSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile &amp; Credentials"
        subtitle="Manage your operator identity, cryptographic MFA keys, active console sessions, and credentials"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
        {/* User Card */}
        <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs p-6 space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-outline-variant/30">
            <div className="w-16 h-16 rounded-full bg-secondary-container text-white font-bold text-2xl flex items-center justify-center shadow-xs">
              SJ
            </div>
            <div>
              <h3 className="font-headline-md text-base font-bold text-on-surface">
                {currentUser.name}
              </h3>
              <p className="font-body-sm text-xs text-on-surface-variant">{currentUser.email}</p>
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-surface-container text-secondary font-label-xs text-[10px] font-bold">
                {currentUser.role}
              </span>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-outline-variant/20">
              <span className="text-outline">Hardware FIDO2 Security Key:</span>
              <span className="font-semibold text-healthy flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px]">verified</span>
                YubiKey 5C NFC
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-outline-variant/20">
              <span className="text-outline">Operator ID:</span>
              <span className="font-mono text-outline">{currentUser.id}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-outline-variant/20">
              <span className="text-outline">Last Successful Authentication:</span>
              <span className="font-mono tabular-nums">{currentUser.lastLogin}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-outline">Privilege Scope:</span>
              <span className="font-semibold text-on-surface">Fleet Wide Governance</span>
            </div>
          </div>

          {/* Change Password Form */}
          <div className="pt-4 border-t border-outline-variant/30">
            <h4 className="font-title-sm text-xs font-bold text-on-surface mb-3">
              Change Console Password
            </h4>

            {passwordSuccess && (
              <div className="p-2.5 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs mb-3 border border-emerald-500/30">
                Password successfully updated and audited.
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-3">
              <div>
                <label className="block text-outline mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/40"
                />
              </div>
              <div>
                <label className="block text-outline mb-1">New Password (12+ characters)</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/40"
                />
              </div>
              <div>
                <label className="block text-outline mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full p-2 rounded-lg bg-surface-container-low border border-outline-variant/40"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-secondary text-on-secondary rounded-lg font-semibold hover:bg-secondary-container transition-all shadow-xs"
              >
                Update Password
              </button>
            </form>
          </div>
        </div>

        {/* Active Sessions List */}
        <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs p-6 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
              <div>
                <h3 className="font-headline-md text-sm font-bold text-on-surface">
                  Active Web Sessions ({sessions.length})
                </h3>
                <p className="text-outline text-[11px] mt-0.5">
                  Workstations currently authenticated with active token access
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSessions(sessions.filter((s) => s.current));
                  addToast('Sessions Invalidated', 'All remote tokens and active sessions have been revoked.', 'warning');
                }}
                className="px-2.5 py-1 text-xs border border-error text-error hover:bg-error-container/20 rounded font-semibold transition-colors"
              >
                Revoke All Others
              </button>
            </div>

            <div className="divide-y divide-outline-variant/20 mt-3">
              {sessions.map((sess) => (
                <div key={sess.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-on-surface">{sess.device}</span>
                      {sess.current && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                          Current Device
                        </span>
                      )}
                    </div>
                    <p className="text-on-surface-variant font-mono text-[11px] mt-0.5">
                      IP: {sess.ip} • Location: {sess.location}
                    </p>
                    <span className="text-[10px] text-outline mt-1 block">
                      Last Activity: {sess.lastActive}
                    </span>
                  </div>

                  {!sess.current && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(sess.id)}
                      className="px-2 py-1 text-xs text-error hover:bg-error-container/20 rounded font-semibold"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="p-3 bg-surface-container-low rounded-xl text-outline text-[11px] leading-relaxed">
            All authenticated sessions sign out automatically after 30 minutes of inactivity in accordance with corporate security policy.
          </div>
        </div>
      </div>
    </div>
  );
};
