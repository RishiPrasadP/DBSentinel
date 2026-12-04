import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiClient } from '@/services/api/apiClient';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated, isInitializing } = useAuth();
  const { addToast } = useToast();

  const registeredEmail = (location.state as { registeredEmail?: string } | null)?.registeredEmail;

  const [email, setEmail] = useState(registeredEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [allowPublicRegistration, setAllowPublicRegistration] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;
    apiClient
      .get<{ allow_public_registration?: boolean }>('/auth/config')
      .then((res) => {
        if (active && res.data) {
          setAllowPublicRegistration(Boolean(res.data.allow_public_registration));
        }
      })
      .catch(() => {
        if (active) setAllowPublicRegistration(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!isInitializing && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || submittingRef.current) return;
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    submittingRef.current = true;
    setIsLoading(true);
    try {
      const result = await login(email, password);

      if (result.success) {
        addToast('Welcome back', `Authenticated as ${email.trim()}.`, 'success');
        navigate('/dashboard');
      } else {
        const msg = result.message || 'Invalid email or password.';
        setErrorMessage(msg);
        addToast(
          result.isNetworkError ? 'Backend Connection Error' : 'Authentication Failed',
          msg,
          'error'
        );
      }
    } finally {
      submittingRef.current = false;
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-theme-base selection:bg-blue-500/20">
      {/* Left Branding Panel */}
      <div className="lg:w-5/12 bg-gradient-to-br from-[#0B1220] via-[#101A2A] to-[#151F30] p-8 lg:p-14 flex flex-col justify-between text-white relative overflow-hidden border-r border-theme-border/60">
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#3B82F6_1px,transparent_1px)] [background-size:20px_20px]" />
        <div className="absolute -top-32 -left-32 w-80 h-80 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 w-80 h-80 rounded-full bg-indigo-600/20 blur-3xl" />

        <div className="relative z-10">
          <Link to="/login" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center group-hover:scale-105 transition-transform">
              <img src="/logo.svg" alt="DBSentinel" className="h-6 w-6 object-contain" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-white block">
                DBSentinel
              </span>
              <span className="text-[10px] text-blue-400 font-semibold tracking-wider uppercase block">
                Enterprise Database Security &amp; Telemetry
              </span>
            </div>
          </Link>

          <div className="mt-16 lg:mt-24 max-w-md">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Fleet Status: 99.98% High Availability
            </div>
            <h1 className="text-3xl lg:text-4xl font-extrabold leading-tight text-white tracking-tight">
              Mission-critical database monitoring at cluster scale.
            </h1>
            <p className="text-slate-300 text-sm mt-4 leading-relaxed">
              Real-time telemetry, zero-overhead eBPF agents, automated threat inspection, and centralized role governance for PostgreSQL, MySQL, MariaDB, MongoDB, and SQL Server.
            </p>
          </div>
        </div>

        <div className="relative z-10 pt-12 border-t border-white/10 flex items-center justify-between text-slate-400 text-xs">
          <span>v2.4 Enterprise Edition</span>
          <span>SOC2 Type II • ISO 27001 Certified</span>
        </div>
      </div>

      {/* Right Login Form Panel with Glassmorphism */}
      <div className="lg:w-7/12 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md my-auto">
          <div className="glass-panel rounded-2xl p-8 lg:p-10 transition-all">
            <div>
              <h2 className="text-xl lg:text-2xl font-bold text-theme-text tracking-tight">
                Sign in to Console
              </h2>
              <p className="text-xs text-theme-muted mt-1">
                Enter your corporate credentials or single sign-on identity
              </p>
            </div>

            {/* Registration success banner */}
            {registeredEmail && !errorMessage && (
              <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>
                  Account created for <strong className="font-mono">{registeredEmail}</strong>. Sign in to continue.
                </span>
              </div>
            )}

            {/* Error Message */}
            {errorMessage && (
              <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2 animate-shake">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-theme-text mb-1.5">
                  Corporate Email
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                    mail
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-theme-input-bg border border-theme-input-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-theme-text">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-blue-500 hover:underline font-semibold"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                    lock
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-theme-input-bg border border-theme-input-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-text"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <span className="material-symbols-outlined text-[17px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="remember"
                  defaultChecked
                  className="rounded border-theme-border text-blue-600 focus:ring-blue-500 h-4 w-4 accent-blue-600"
                />
                <label htmlFor="remember" className="text-theme-muted text-xs cursor-pointer select-none">
                  Enforce hardware MFA token on this workstation
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 py-3 px-4 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <span className="material-symbols-outlined text-[18px] animate-spin">refresh</span>
                ) : (
                  <span className="material-symbols-outlined text-[18px]">lock_open</span>
                )}
                <span>{isLoading ? 'Authenticating...' : 'Sign In to Console'}</span>
              </button>
            </form>

            {/* Link to Sign Up (only shown when explicitly enabled in deployment config) */}
            <div className="mt-6 pt-6 border-t border-theme-border/60 text-center text-xs">
              {allowPublicRegistration ? (
                <>
                  <span className="text-theme-muted">New organization or administrator? </span>
                  <Link to="/signup" className="text-blue-500 font-bold hover:underline">
                    Create an Account
                  </Link>
                </>
              ) : (
                <span className="text-theme-muted">
                  Private organization deployment — accounts are provisioned by your administrator.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
