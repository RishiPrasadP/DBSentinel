import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';

export const SettingsPage: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const { addToast } = useToast();
  const [activeSection, setActiveSection] = useState<'general' | 'organization' | 'security' | 'monitoring'>('general');
  const [backendUrl, setBackendUrl] = useState('http://127.0.0.1:8000/api/v1');
  const [retentionDays, setRetentionDays] = useState('90');
  const [sessionTimeout, setSessionTimeout] = useState('30');
  const [mfaEnforced, setMfaEnforced] = useState(true);

  const handleSave = () => {
    addToast('Configuration Saved', 'Platform settings and connection parameters synchronized.', 'success');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Configuration"
        subtitle="Manage global platform configurations, FastAPI backend connections, security parameters, and telemetry retention"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
        {/* Navigation Sidebar */}
        <div className="lg:col-span-3 space-y-1">
          {[
            { id: 'general', label: 'General & Appearance', icon: 'palette' },
            { id: 'organization', label: 'Organization & API', icon: 'business' },
            { id: 'security', label: 'Authentication & MFA', icon: 'security' },
            { id: 'monitoring', label: 'Telemetry & Retention', icon: 'analytics' },
          ].map((sec) => (
            <button
              key={sec.id}
              onClick={() => setActiveSection(sec.id as typeof activeSection)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-all font-semibold ${
                activeSection === sec.id
                  ? 'bg-blue-600/15 text-blue-500 border border-blue-500/20'
                  : 'text-theme-muted hover:bg-theme-card hover:text-theme-text'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">{sec.icon}</span>
              <span>{sec.label}</span>
            </button>
          ))}
        </div>

        {/* Content Panel */}
        <div className="lg:col-span-9 bg-theme-card border border-theme-border rounded-xl shadow-card p-6 space-y-6">
          {activeSection === 'general' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-theme-text">
                  Interface Appearance & Theme
                </h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Choose your monitoring theme. DBSentinel provides high-contrast Dark, Light, and System synchronization.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 max-w-md">
                {(['dark', 'light', 'system'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTheme(t);
                      addToast('Theme Updated', `Active theme changed to ${t} mode.`, 'info');
                    }}
                    className={`p-3.5 rounded-xl border text-center capitalize font-semibold transition-all flex flex-col items-center gap-1.5 ${
                      theme === t
                        ? 'border-blue-500 bg-blue-500/10 text-blue-500 shadow-xs'
                        : 'border-theme-border hover:bg-theme-base text-theme-muted hover:text-theme-text'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {t === 'dark' ? 'dark_mode' : t === 'light' ? 'light_mode' : 'settings_brightness'}
                    </span>
                    <span>{t} Mode</span>
                  </button>
                ))}
              </div>

              <div className="pt-4 border-t border-theme-border">
                <label className="block font-semibold mb-1 text-theme-text">Timezone Display</label>
                <select
                  aria-label="Timezone"
                  defaultValue="UTC"
                  className="p-2 rounded-lg bg-theme-base border border-theme-border max-w-xs w-full text-xs text-theme-text focus:outline-none focus:border-blue-500"
                >
                  <option value="UTC">Coordinated Universal Time (UTC)</option>
                  <option value="EST">US Eastern Time (UTC-5)</option>
                  <option value="PST">US Pacific Time (UTC-8)</option>
                  <option value="IST">India Standard Time (UTC+5:30)</option>
                </select>
              </div>
            </div>
          )}

          {activeSection === 'organization' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-theme-text">
                  Backend API & FastAPI Connection
                </h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Configured base URL for REST endpoints and live WebSocket telemetry ingestion.
                </p>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-theme-text">FastAPI Backend Endpoint</label>
                <input
                  type="text"
                  value={backendUrl}
                  onChange={(e) => setBackendUrl(e.target.value)}
                  className="w-full max-w-lg p-2.5 rounded-lg bg-theme-base border border-theme-border font-mono text-xs text-theme-text focus:outline-none focus:border-blue-500"
                />
                <span className="text-[10px] text-theme-muted block mt-1">
                  Default: <code className="text-blue-500">http://127.0.0.1:8000/api/v1</code>
                </span>
              </div>

              <div className="pt-4 border-t border-theme-border">
                <label className="block font-semibold mb-1 text-theme-text">Organization Name</label>
                <input
                  type="text"
                  defaultValue="Enterprise Cloud Operations Ltd"
                  className="w-full max-w-lg p-2.5 rounded-lg bg-theme-base border border-theme-border text-theme-text text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          )}

          {activeSection === 'security' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-theme-text">
                  Authentication & Session Controls
                </h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Enforce zero-trust controls for console administrators.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-3.5 bg-theme-base border border-theme-border rounded-xl">
                  <div>
                    <span className="font-bold text-theme-text block">Mandatory Hardware MFA</span>
                    <span className="text-theme-muted text-[11px]">Require WebAuthn / FIDO2 security keys for all console logins.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={mfaEnforced}
                    onChange={() => setMfaEnforced(!mfaEnforced)}
                    className="w-4 h-4 text-blue-600 rounded accent-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-theme-text">Session Inactivity Timeout</label>
                  <select
                    aria-label="Session Inactivity Timeout"
                    value={sessionTimeout}
                    onChange={(e) => setSessionTimeout(e.target.value)}
                    className="p-2 rounded-lg bg-theme-base border border-theme-border max-w-xs w-full text-xs text-theme-text focus:outline-none focus:border-blue-500"
                  >
                    <option value="15">15 Minutes</option>
                    <option value="30">30 Minutes (Recommended)</option>
                    <option value="60">1 Hour</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'monitoring' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-theme-text">
                  Telemetry Aggregation & Retention
                </h3>
                <p className="text-theme-muted text-[11px] mt-0.5">
                  Configure raw metrics rollups and cold storage archiving.
                </p>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-theme-text">Rolling Metrics Retention Policy</label>
                <select
                  aria-label="Rolling Metrics Retention Policy"
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(e.target.value)}
                  className="p-2 rounded-lg bg-theme-base border border-theme-border max-w-xs w-full text-xs text-theme-text focus:outline-none focus:border-blue-500"
                >
                  <option value="30">30 Days (Standard)</option>
                  <option value="90">90 Days (Enterprise SOC2)</option>
                  <option value="365">1 Year (Long-term Compliance)</option>
                </select>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-theme-border flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg font-semibold text-xs shadow-xs hover:bg-blue-700 transition-all"
            >
              Save Configuration
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
