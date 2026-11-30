import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export const ForgotPasswordPage: React.FC = () => {
  const { forgotPassword } = useAuth();
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      addToast('Invalid Email', 'Please enter a valid work email address.', 'error');
      return;
    }

    setIsLoading(true);
    const result = await forgotPassword(email);
    setIsLoading(false);
    setSubmitted(true);
    if (result.resetToken) {
      setResetToken(result.resetToken);
    }
    addToast('Reset Instructions Dispatched', result.message, 'success');
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-theme-base relative overflow-hidden">
      {/* Background glow meshes */}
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
          <h1 className="text-xl font-bold text-theme-text">Reset Master Credentials</h1>
          <p className="text-xs text-theme-muted mt-1">
            We will verify your corporate identity and dispatch an encrypted password recovery token
          </p>
        </div>

        <div className="bg-theme-card/90 backdrop-blur-xl border border-theme-border rounded-2xl p-7 lg:p-9 shadow-card">
          {!submitted ? (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-theme-text mb-1.5">
                  Corporate Work Email
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                    mail
                  </span>
                  <input
                    type="email"
                    required
                    placeholder="operator@sentinel.internal"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder-theme-muted focus:outline-none focus:border-blue-500 transition-colors"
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
                  <span className="material-symbols-outlined text-[18px]">send</span>
                )}
                <span>{isLoading ? 'Dispatching Recovery Key...' : 'Send Password Reset Link'}</span>
              </button>
            </form>
          ) : (
            <div className="text-center py-2 space-y-4 text-xs">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-[24px]">mark_email_read</span>
              </div>
              <div>
                <h3 className="font-bold text-theme-text text-sm">Recovery Link Dispatched</h3>
                <p className="text-theme-muted text-xs mt-1">
                  If an account exists for <strong className="text-theme-text">{email}</strong>, an encrypted reset link has been dispatched with a 60-minute expiration window.
                </p>
              </div>

              {resetToken && (
                <div className="p-3 bg-theme-base border border-theme-border rounded-xl text-left font-mono text-[11px] space-y-1">
                  <span className="text-[10px] text-blue-500 uppercase font-bold tracking-wider block font-sans">
                    Development Sandbox Quick-Access:
                  </span>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(resetToken)}`}
                    className="text-blue-500 underline break-all block"
                  >
                    Click here to simulate reset link
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="text-theme-muted hover:text-theme-text text-xs underline"
              >
                Try a different email address
              </button>
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-theme-border/60 text-center text-xs">
            <Link to="/login" className="text-blue-500 font-semibold hover:underline flex items-center justify-center gap-1">
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Back to Login</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
