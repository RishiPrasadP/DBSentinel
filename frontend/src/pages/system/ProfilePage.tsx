import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const displayName = user?.fullName || user?.email || 'Authenticated User';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'U';

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      addToast('Validation Error', 'New password and confirmation do not match.', 'error');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    addToast(
      'Password Reset Flow',
      'Use Forgot Password from login or reset-password link to rotate credentials.',
      'info'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile &amp; Credentials"
        subtitle="Manage your operator identity, active console session, and account details"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
        {/* User Card */}
        <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs p-6 space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-outline-variant/30">
            <div className="w-16 h-16 rounded-full bg-secondary-container text-white font-bold text-2xl flex items-center justify-center shadow-xs">
              {initials}
            </div>
            <div>
              <h3 className="font-headline-md text-base font-bold text-on-surface">
                {displayName}
              </h3>
              <p className="font-body-sm text-xs text-on-surface-variant">{user?.email || '—'}</p>
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-surface-container text-secondary font-label-xs text-[10px] font-bold">
                {user?.role || 'Member'}
              </span>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-outline-variant/20">
              <span className="text-outline">Organization:</span>
              <span className="font-semibold text-on-surface">
                {user?.organization || 'Personal Workspace'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-outline-variant/20">
              <span className="text-outline">Operator ID:</span>
              <span className="font-mono text-outline">{user?.id || '—'}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-outline">Verification Status:</span>
              <span className="font-semibold text-on-surface">
                {user?.isVerified ? 'Verified' : 'Standard'}
              </span>
            </div>
          </div>

          {/* Change Password Form */}
          <div className="pt-4 border-t border-outline-variant/30">
            <h4 className="font-title-sm text-xs font-bold text-on-surface mb-3">
              Change Console Password
            </h4>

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

        {/* Active Session */}
        <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs p-6 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/30">
              <div>
                <h3 className="font-headline-md text-sm font-bold text-on-surface">
                  Active Web Session (1)
                </h3>
                <p className="text-outline text-[11px] mt-0.5">
                  Current authenticated console browser session
                </p>
              </div>
            </div>

            <div className="divide-y divide-outline-variant/20 mt-3">
              <div className="py-3.5 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-on-surface">Current Web Browser</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                      Active Token
                    </span>
                  </div>
                  <p className="text-on-surface-variant font-mono text-[11px] mt-0.5">
                    Account: {user?.email || 'Authenticated User'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 bg-surface-container-low rounded-xl text-outline text-[11px] leading-relaxed">
            Your workspace resources are isolated to your authenticated user ID and protected with JWT bearer authentication.
          </div>
        </div>
      </div>
    </div>
  );
};
