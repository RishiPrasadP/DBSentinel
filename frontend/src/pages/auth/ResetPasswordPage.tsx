import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';

export const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { resetPassword } = useAuth();
  const { addToast } = useToast();

  const tokenFromUrl = searchParams.get('token') || '';
  const [token, setToken] = useState(tokenFromUrl);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!token.trim()) {
      setErrorMessage('Missing password reset security token.');
      return;
    }

    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    const result = await resetPassword(token, newPassword, confirmPassword);
    setIsLoading(false);

    if (result.success) {
      addToast('Password Reset Successfully', result.message, 'success');
      navigate('/login');
    } else {
      setErrorMessage(result.message);
      addToast('Reset Failed', result.message, 'error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-theme-base relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-blue-600/15 blur-3xl" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-indigo-600/15 blur-3xl" />

      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-6">
          <Link to="/login" className="inline-flex items-center gap-2 mb-2">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
              <img src="/logo.svg" alt="DBSentinel" className="h-5 w-5 object-contain" />
            </div>
            <span className="text-lg font-bold text-theme-text">DBSentinel</span>
          </Link>
          <h1 className="text-xl font-bold text-theme-text">Choose New Master Password</h1>
          <p className="text-xs text-theme-muted mt-1">
            Establish a new high-entropy credential for your administrative identity
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-7 lg:p-9">
          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {!tokenFromUrl && (
              <div>
                <label className="block font-semibold text-theme-text mb-1.5">
                  Reset Security Token
                </label>
                <input
                  type="text"
                  required
                  placeholder="Paste rst_... token here"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-theme-text mb-1.5">
                New Master Password
              </label>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                  lock
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-text"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              <PasswordStrengthMeter password={newPassword} />
            </div>

            <div>
              <label className="block font-semibold text-theme-text mb-1.5">
                Confirm New Password
              </label>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                  lock_reset
                </span>
                <input
                  type="password"
                  required
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-3 px-4 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isLoading ? (
                <span className="material-symbols-outlined text-[18px] animate-spin">refresh</span>
              ) : (
                <span className="material-symbols-outlined text-[18px]">key</span>
              )}
              <span>{isLoading ? 'Updating Security Credentials...' : 'Save New Password & Sign In'}</span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-theme-border/60 text-center text-xs">
            <Link to="/login" className="text-blue-500 font-semibold hover:underline">
              Cancel and Return to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
