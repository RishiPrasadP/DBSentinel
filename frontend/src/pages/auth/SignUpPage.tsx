import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { apiClient } from '@/services/api/apiClient';

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { addToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [allowPublicRegistration, setAllowPublicRegistration] = useState<boolean | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;
    apiClient
      .get<{ allow_public_registration?: boolean }>('/auth/config')
      .then((res) => {
        if (active) {
          setAllowPublicRegistration(Boolean(res.data?.allow_public_registration));
        }
      })
      .catch(() => {
        if (active) setAllowPublicRegistration(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || submittingRef.current) return;
    setErrorMessage(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    // 1. Client validations
    if (trimmedName.length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Please provide a valid corporate work email address.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters in length.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Password and confirmation do not match.');
      return;
    }

    if (!termsAccepted) {
      setErrorMessage('You must accept the terms of service and security policy to continue.');
      return;
    }

    submittingRef.current = true;
    setIsLoading(true);
    try {
      const result = await register({
        fullName: trimmedName,
        email: trimmedEmail,
        organization: organization.trim() || undefined,
        password,
        confirmPassword,
        termsAccepted,
      });

      if (result.success) {
        addToast(
          'Account Created Successfully',
          result.message || 'Please sign in with your new credentials.',
          'success'
        );
        navigate('/login', {
          replace: true,
          state: { registeredEmail: trimmedEmail.toLowerCase() },
        });
      } else {
        const msg = result.message || 'Registration failed. Please check your details.';
        setErrorMessage(msg);
        addToast(
          result.isNetworkError
            ? 'Backend Connection Error'
            : result.status === 409
            ? 'Account Already Exists'
            : 'Registration Error',
          msg,
          'error'
        );
      }
    } finally {
      submittingRef.current = false;
      setIsLoading(false);
    }
  };

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-theme-base selection:bg-blue-500/20">
      {/* Left Observability Hero Panel */}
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
                Enterprise Database Observability
              </span>
            </div>
          </Link>

          <div className="mt-12 lg:mt-20 max-w-md">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-semibold mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
              Start Monitoring in Under 3 Minutes
            </div>
            <h1 className="text-3xl lg:text-4xl font-extrabold leading-tight text-white tracking-tight">
              Observability engineered for high-throughput databases.
            </h1>
            <p className="text-slate-300 text-sm mt-3.5 leading-relaxed">
              Unified telemetry pipelines, zero-overhead eBPF kernel agents, continuous deadlock analysis, and least-privilege role governance across your database clusters.
            </p>

            <div className="mt-8 space-y-3 text-xs text-slate-300">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-emerald-400 text-[18px]">verified</span>
                <span>Support for PostgreSQL, MySQL, MariaDB, MongoDB &amp; SQL Server</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-emerald-400 text-[18px]">lock</span>
                <span>Zero stored plaintext credentials • Military-grade AES encryption</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-emerald-400 text-[18px]">shield</span>
                <span>SOC2 Type II • ISO 27001 readiness compliant</span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-8 border-t border-white/10 flex items-center justify-between text-slate-400 text-xs">
          <span>v2.4 Enterprise Edition</span>
          <span>End-to-End Encrypted Telemetry</span>
        </div>
      </div>

      {/* Right Registration Form with Glassmorphism */}
      <div className="lg:w-7/12 flex items-center justify-center p-6 lg:p-12 relative overflow-y-auto">
        <div className="w-full max-w-lg my-auto">
          {/* Glassmorphic Container Card */}
          <div className="glass-panel rounded-2xl p-7 lg:p-9 transition-all">
            <div>
              <h2 className="text-xl lg:text-2xl font-bold text-theme-text tracking-tight">
                Create Sentinel Account
              </h2>
              <p className="text-xs text-theme-muted mt-1">
                Register your administrative operator credentials to access cluster monitoring
              </p>
            </div>

            {/* Registration disabled banner for private organization deployments */}
            {allowPublicRegistration === false && (
              <div className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <span className="material-symbols-outlined text-[18px]">lock</span>
                  <span>Self-Registration Disabled</span>
                </div>
                <p>
                  Public account registration is disabled in this organization deployment. Please sign in with credentials provisioned by your administrator.
                </p>
                <Link to="/login" className="inline-block font-bold text-blue-500 hover:underline">
                  Return to Sign In
                </Link>
              </div>
            )}

            {/* Error banner */}
            {errorMessage && (
              <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2 animate-shake">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-xs">
              {/* Full Name */}
              <div>
                <label className="block font-semibold text-theme-text mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                    person
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Jordan Taylor"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                  />
                </div>
              </div>

              {/* Work Email & Organization Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-theme-text mb-1">
                    Work Email <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                      mail
                    </span>
                    <input
                      type="email"
                      required
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-theme-text mb-1">
                    Organization <span className="text-theme-muted font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                      business
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. Cloud Ops Ltd"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block font-semibold text-theme-text mb-1">
                  Master Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                    lock
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text placeholder:text-theme-muted/75 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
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

                {/* Password Strength Indicator */}
                <PasswordStrengthMeter password={password} />
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block font-semibold text-theme-text mb-1">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted text-[17px]">
                    lock_reset
                  </span>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`w-full pl-9 pr-10 py-2.5 rounded-lg bg-theme-base border text-theme-text placeholder:text-theme-muted/75 focus:outline-none transition-all ${
                      confirmPassword.length > 0
                        ? passwordsMatch
                          ? 'border-emerald-500 focus:border-emerald-500'
                          : 'border-rose-500 focus:border-rose-500'
                        : 'border-theme-border focus:border-blue-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-theme-muted hover:text-theme-text"
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    <span className="material-symbols-outlined text-[17px]">
                      {showConfirmPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                {confirmPassword.length > 0 && (
                  <p
                    className={`text-[10px] mt-1 font-semibold flex items-center gap-1 ${
                      passwordsMatch ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[12px]">
                      {passwordsMatch ? 'check' : 'close'}
                    </span>
                    {passwordsMatch ? 'Passwords match perfectly.' : 'Passwords do not match.'}
                  </p>
                )}
              </div>

              {/* Terms and conditions */}
              <div className="flex items-start gap-2 pt-1">
                <input
                  type="checkbox"
                  id="terms"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="rounded border-theme-border text-blue-600 focus:ring-blue-500 h-4 w-4 mt-0.5 accent-blue-600"
                />
                <label htmlFor="terms" className="text-theme-muted text-[11px] leading-relaxed cursor-pointer select-none">
                  I agree to the DBSentinel <a href="#terms" className="text-blue-500 hover:underline">Terms of Service</a>,{' '}
                  <a href="#privacy" className="text-blue-500 hover:underline">Privacy Policy</a>, and least-privilege telemetry governance protocols.
                </label>
              </div>

              {/* Submit CTA with gradient */}
              <button
                type="submit"
                disabled={isLoading || allowPublicRegistration === false}
                className="w-full mt-2 py-3 px-4 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <span className="material-symbols-outlined text-[18px] animate-spin">refresh</span>
                ) : (
                  <span className="material-symbols-outlined text-[18px]">how_to_reg</span>
                )}
                <span>{isLoading ? 'Creating Account & Setting Up Vault...' : 'Create Sentinel Account'}</span>
              </button>
            </form>

            {/* Already have an account */}
            <div className="mt-6 pt-5 border-t border-theme-border/60 text-center text-xs">
              <span className="text-theme-muted">Already registered on console? </span>
              <Link to="/login" className="text-blue-500 font-bold hover:underline">
                Sign in to Console
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
