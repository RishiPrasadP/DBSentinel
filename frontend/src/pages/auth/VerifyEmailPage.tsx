import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, verifyEmail, resendVerification } = useAuth();
  const { addToast } = useToast();

  const token = searchParams.get('token');
  const emailParam = searchParams.get('email') || user?.email || 'operator@sentinel.internal';

  const [status, setStatus] = useState<'verifying' | 'verified' | 'pending' | 'failed'>(
    token ? 'verifying' : user?.isVerified ? 'verified' : 'pending'
  );
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (token) {
      verifyEmail(token).then((res) => {
        if (res.success) {
          setStatus('verified');
          addToast('Email Verified', res.message, 'success');
        } else {
          setStatus('failed');
          addToast('Verification Failed', res.message, 'error');
        }
      });
    }
  }, [token, verifyEmail, addToast]);

  const handleResend = async () => {
    setResending(true);
    const res = await resendVerification(emailParam);
    setResending(false);
    addToast('Verification Link Sent', res.message, 'info');
  };

  const handleManualSimulateVerify = () => {
    setStatus('verified');
    addToast('Identity Verified', `Account ${emailParam} confirmed for cluster telemetry.`, 'success');
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-theme-base relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-blue-600/15 blur-3xl" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-indigo-600/15 blur-3xl" />

      <div className="w-full max-w-md relative z-10 text-center">
        <Link to="/login" className="inline-flex items-center gap-2 mb-6">
          <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
            <img src="/logo.svg" alt="DBSentinel" className="h-5 w-5 object-contain" />
          </div>
          <span className="text-lg font-bold text-theme-text">DBSentinel</span>
        </Link>

        <div className="bg-theme-card/90 backdrop-blur-xl border border-theme-border rounded-2xl p-8 lg:p-10 shadow-card">
          {status === 'verifying' && (
            <div className="py-6 space-y-4">
              <div className="w-14 h-14 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center mx-auto animate-spin">
                <span className="material-symbols-outlined text-[28px]">refresh</span>
              </div>
              <h2 className="text-lg font-bold text-theme-text">Validating Security Token</h2>
              <p className="text-xs text-theme-muted">
                Connecting to Sentinel identity directory and confirming email ownership...
              </p>
            </div>
          )}

          {status === 'verified' && (
            <div className="py-4 space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(16,185,129,0.25)]">
                <span className="material-symbols-outlined text-[32px]">verified</span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-theme-text">Email Address Confirmed</h2>
                <p className="text-xs text-theme-muted mt-1.5 leading-relaxed">
                  Your identity <strong className="text-theme-text">{emailParam}</strong> is fully verified. You have full access to database onboarding and cluster administration.
                </p>
              </div>

              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="w-full py-3 px-4 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 mt-4"
              >
                <span>Launch Fleet Dashboard</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
            </div>
          )}

          {status === 'pending' && (
            <div className="py-2 space-y-4">
              <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto animate-pulse">
                <span className="material-symbols-outlined text-[30px]">mark_email_unread</span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-theme-text">Verify Your Email Address</h2>
                <p className="text-xs text-theme-muted mt-1.5 leading-relaxed">
                  We sent a confirmation link to <strong className="text-theme-text">{emailParam}</strong>. Please check your inbox and click the verification link.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-theme-base border border-theme-border text-left text-xs space-y-2">
                <div className="flex items-center gap-2 text-theme-text font-semibold">
                  <span className="material-symbols-outlined text-blue-500 text-[18px]">info</span>
                  <span>Can't find the email?</span>
                </div>
                <p className="text-theme-muted text-[11px] leading-relaxed">
                  Check your spam/junk folder, or request a fresh link below.
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs border border-theme-border text-theme-text hover:bg-theme-base transition-colors flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[16px]">forward_to_inbox</span>
                  <span>{resending ? 'Sending...' : 'Resend Verification Email'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleManualSimulateVerify}
                  className="w-full py-2.5 px-4 rounded-xl font-bold text-xs text-white bg-blue-600 hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  <span>Simulate Instant Verification</span>
                </button>
              </div>
            </div>
          )}

          {status === 'failed' && (
            <div className="py-4 space-y-4">
              <div className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-[32px]">error</span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-theme-text">Verification Link Expired</h2>
                <p className="text-xs text-theme-muted mt-1.5 leading-relaxed">
                  This verification token has either expired or already been redeemed.
                </p>
              </div>

              <button
                type="button"
                onClick={handleResend}
                className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                Request Fresh Verification Link
              </button>
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-theme-border/60 text-xs text-theme-muted">
            <Link to="/login" className="hover:text-theme-text">
              Return to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
