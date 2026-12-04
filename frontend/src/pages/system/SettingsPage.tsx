import React, { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { FormSelect } from '@/components/ui';

export const SettingsPage: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const { addToast } = useToast();
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState<'general' | 'organization' | 'security' | 'monitoring'>('general');
  const [backendUrl, setBackendUrl] = useState(import.meta.env.VITE_API_BASE_URL || '/api/v1');
  const [orgName, setOrgName] = useState(user?.organization || '');
  const [timezone, setTimezone] = useState('UTC');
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

              <div className="pt-4 border-t border-theme-border max-w-xs">
                <FormSelect
                  label="Timezone Display"
                  value={timezone}
                  onChange={setTimezone}
                  options={[
                    { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
                    { value: 'EST', label: 'US Eastern Time (UTC-5)' },
                    { value: 'PST', label: 'US Pacific Time (UTC-8)' },
                    { value: 'IST', label: 'India Standard Time (UTC+5:30)' },
                  ]}
                />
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
                  Default: <code className="text-blue-500">/api/v1</code> (routed internally through Nginx reverse proxy)
                </span>
              </div>

              <div className="pt-4 border-t border-theme-border">
                <label className="block font-semibold mb-1 text-theme-text">Organization Name</label>
                <input
                  type="text"
                  placeholder="e.g. Acme Data Operations"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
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

                <div className="max-w-xs">
                  <FormSelect
                    label="Session Inactivity Timeout"
                    value={sessionTimeout}
                    onChange={setSessionTimeout}
                    options={[
                      { value: '15', label: '15 Minutes' },
                      { value: '30', label: '30 Minutes (Recommended)' },
                      { value: '60', label: '1 Hour' },
                    ]}
                  />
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

              <div className="max-w-xs">
                <FormSelect
                  label="Rolling Metrics Retention Policy"
                  value={retentionDays}
                  onChange={setRetentionDays}
                  options={[
                    { value: '30', label: '30 Days (Standard)' },
                    { value: '90', label: '90 Days (Enterprise SOC2)' },
                    { value: '365', label: '1 Year (Long-term Compliance)' },
                  ]}
                />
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
