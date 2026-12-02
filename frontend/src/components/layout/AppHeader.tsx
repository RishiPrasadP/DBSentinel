import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Environment } from '@/types';
import { useTheme, ThemeMode } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/services/api/apiClient';
import { FormSelect } from '@/components/ui';

interface AppHeaderProps {
  collapsed?: boolean;
  onOpenMobile?: () => void;
  selectedEnv: Environment;
  onSelectEnv: (env: Environment) => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  collapsed = false,
  onOpenMobile,
  selectedEnv,
  onSelectEnv,
}) => {
  const navigate = useNavigate();
  const { theme, setTheme, isDark } = useTheme();
  const { addToast } = useToast();
  const { user, logout, isAuthenticated, isInitializing } = useAuth();

  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [searchResults, setSearchResults] = useState<Array<{ title: string; type: string; path: string }>>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [connectedServerCount, setConnectedServerCount] = useState(0);

  const loadHeaderTelemetry = React.useCallback(async () => {
    if (!isAuthenticated || isInitializing) return;
    try {
      const [srvRes, dbRes, alertRes] = await Promise.all([
        apiClient.get<any[]>('/servers').catch(() => ({ data: [] })),
        apiClient.get<any[]>('/databases').catch(() => ({ data: [] })),
        apiClient.get<any[]>('/alerts').catch(() => ({ data: [] })),
      ]);
      const servers = Array.isArray(srvRes?.data) ? srvRes.data : [];
      const databases = Array.isArray(dbRes?.data) ? dbRes.data : [];
      const alertItems = Array.isArray(alertRes?.data) ? alertRes.data : [];

      setConnectedServerCount(
        servers.filter((s) => (s.agent_status || '').toLowerCase() === 'connected').length
      );
      setAlerts(alertItems.filter((a) => (a.status || '').toLowerCase() !== 'resolved'));
      setSearchResults([
        ...servers.map((s) => ({
          title: s.hostname,
          type: `Server (${s.region || 'Unassigned'})`,
          path: '/servers',
        })),
        ...databases.map((d) => ({
          title: d.name,
          type: `Database (${d.engine || 'Unknown'})`,
          path: `/databases/${d.id}`,
        })),
        ...alertItems.map((a) => ({
          title: a.title || 'Alert',
          type: `Alert (${(a.severity || 'info').toUpperCase()})`,
          path: '/alerts-center',
        })),
      ]);
    } catch {
      // Gracefully keep empty workspace
    }
  }, [isAuthenticated, isInitializing]);

  useEffect(() => {
    if (!isAuthenticated || isInitializing) return;
    void loadHeaderTelemetry();
  }, [isAuthenticated, isInitializing, loadHeaderTelemetry]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void loadHeaderTelemetry().finally(() => {
      setIsRefreshing(false);
      addToast('Telemetry Synchronized', 'Synced live state for your registered resources.', 'success');
    });
  };

  const sampleSearchHits = searchResults.filter(
    (item) =>
      searchQuery.trim() === '' ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.type.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <header
      className={`fixed top-0 right-0 h-16 bg-theme-sidebar border-b border-theme-border z-30 px-4 lg:px-6 flex items-center justify-between shadow-xs transition-all duration-300 ${
        collapsed ? 'left-0 lg:left-[72px]' : 'left-0 lg:left-[260px]'
      }`}
    >
      {/* Left section: Mobile menu + Env selector + Search */}
      <div className="flex items-center gap-3 lg:gap-4 flex-1 max-w-2xl">
        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={onOpenMobile}
          className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg text-theme-muted hover:text-theme-text hover:bg-theme-subtle transition-colors"
          title="Open menu"
        >
          <span className="material-symbols-outlined text-[22px]">menu</span>
        </button>

        {/* Environment Selector */}
        <div className="w-44 sm:w-48 flex-shrink-0">
          <FormSelect
            compact
            ariaLabel="Select Environment"
            value={selectedEnv}
            onChange={(val) => {
              onSelectEnv(val as Environment);
              addToast('Environment Changed', `Switched context to ${val}`, 'info');
            }}
            options={[
              { value: 'Production (US-East)', label: 'Production (US-East)' },
              { value: 'Staging (EU-Central)', label: 'Staging (EU-Central)' },
              { value: 'DR-Cluster (AP-South)', label: 'DR-Cluster (AP-South)' },
            ]}
          />
        </div>

        {/* Global Search Bar with ⌘K badge */}
        <div className="relative flex-1 max-w-sm hidden sm:block" ref={searchRef}>
          <span className="material-symbols-outlined text-theme-muted absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px]">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search servers, databases, metrics..."
            className="w-full bg-theme-subtle border border-theme-border rounded-lg pl-9 pr-12 py-1.5 text-xs text-theme-text placeholder:text-theme-subtle focus:outline-none focus:border-blue-500 shadow-xs"
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-theme-card border border-theme-border font-mono text-[10px] text-theme-muted">
            ⌘K
          </span>

          {/* Search Dropdown Results */}
          {searchOpen && (
            <div className="absolute top-full left-0 right-0 mt-1.5 bg-theme-card border border-theme-border rounded-xl shadow-xl p-2 z-50 animate-slide-in">
              <div className="px-2 py-1 text-[10px] font-bold text-theme-subtle uppercase tracking-wider">
                Quick Navigation Results
              </div>
              <div className="flex flex-col space-y-1 mt-1 max-h-60 overflow-y-auto">
                {sampleSearchHits.length > 0 ? (
                  sampleSearchHits.map((hit, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate(hit.path);
                      }}
                      className="flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-theme-subtle text-left transition-colors"
                    >
                      <span className="text-xs font-medium text-theme-text truncate">
                        {hit.title}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-theme-subtle text-theme-muted font-semibold">
                        {hit.type}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-3 text-center text-theme-muted text-xs">
                    {searchQuery.trim()
                      ? `No results found for "${searchQuery}"`
                      : 'No registered servers, databases, or alerts yet.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right section: Agent mesh + Refresh + Notifications + Theme switcher + Profile */}
      <div className="flex items-center gap-2 lg:gap-3">
        {/* Agent Connection Badge */}
        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-theme-card border border-theme-border">
          <span
            className={`w-2 h-2 rounded-full ${
              connectedServerCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
            }`}
          ></span>
          <span className="text-[11px] text-theme-muted font-semibold font-mono">
            {connectedServerCount > 0
              ? `${connectedServerCount} Node${connectedServerCount === 1 ? '' : 's'} Synced`
              : '0 Nodes Synced'}
          </span>
        </div>

        {/* Quick Refresh */}
        <button
          type="button"
          onClick={handleRefresh}
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-theme-border text-theme-muted hover:text-theme-text hover:bg-theme-subtle transition-colors"
          title="Force Telemetry Sync"
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              isRefreshing ? 'animate-spin text-blue-500' : ''
            }`}
          >
            refresh
          </span>
        </button>

        {/* Three-State Theme Switcher (Dark, Light, System) */}
        <div className="relative" ref={themeRef}>
          <button
            type="button"
            onClick={() => setThemeMenuOpen(!themeMenuOpen)}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-theme-border text-theme-muted hover:text-theme-text hover:bg-theme-subtle transition-colors"
            title={`Current Theme: ${theme.toUpperCase()}`}
          >
            <span className="material-symbols-outlined text-[18px]">
              {theme === 'dark' ? 'dark_mode' : theme === 'light' ? 'light_mode' : 'settings_brightness'}
            </span>
          </button>

          {themeMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-44 bg-theme-card border border-theme-border rounded-xl shadow-xl py-1.5 z-50 animate-slide-in text-xs font-semibold">
              <div className="px-3 py-1.5 text-[10px] text-theme-subtle uppercase tracking-wider border-b border-theme-border/60">
                Interface Theme
              </div>
              {(['dark', 'light', 'system'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setTheme(mode);
                    setThemeMenuOpen(false);
                    addToast('Theme Updated', `Switched to ${mode} mode`, 'info');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-left capitalize transition-colors ${
                    theme === mode
                      ? 'bg-blue-500/10 text-blue-500 font-bold'
                      : 'text-theme-text hover:bg-theme-subtle'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px]">
                      {mode === 'dark' ? 'dark_mode' : mode === 'light' ? 'light_mode' : 'settings_brightness'}
                    </span>
                    <span>{mode} Mode</span>
                  </span>
                  {theme === mode && (
                    <span className="material-symbols-outlined text-[16px]">check</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-theme-border text-theme-muted hover:text-theme-text hover:bg-theme-subtle transition-colors relative"
            title="Notifications"
          >
            <span className="material-symbols-outlined text-[18px]">notifications</span>
            {alerts.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                {alerts.length}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 bg-theme-card border border-theme-border rounded-xl shadow-xl p-3 z-50 animate-slide-in text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-theme-border/60">
                <span className="font-bold text-theme-text">Recent Alerts &amp; Events</span>
                {alerts.length > 0 && (
                  <span
                    onClick={() => {
                      addToast('Notifications Reviewed', 'Open Alerts Center to resolve incidents.', 'info');
                      setNotificationsOpen(false);
                      navigate('/alerts-center');
                    }}
                    className="text-[11px] text-blue-500 font-semibold cursor-pointer hover:underline"
                  >
                    Open Alerts
                  </span>
                )}
              </div>
              <div className="flex flex-col space-y-2 mt-2 max-h-64 overflow-y-auto">
                {alerts.length > 0 ? (
                  alerts.slice(0, 5).map((alert) => {
                    const sev = (alert.severity || 'info').toLowerCase();
                    const isCrit = sev === 'critical' || sev === 'p1';
                    return (
                      <div
                        key={alert.id}
                        onClick={() => {
                          setNotificationsOpen(false);
                          navigate('/alerts-center');
                        }}
                        className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                          isCrit
                            ? 'bg-rose-500/10 border-rose-500/20 hover:bg-rose-500/15'
                            : 'bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-bold text-[11px] truncate ${isCrit ? 'text-rose-400' : 'text-amber-400'}`}>
                            {alert.title || 'Alert'}
                          </span>
                          <span className="text-theme-subtle text-[10px] uppercase">{sev}</span>
                        </div>
                        {alert.description && (
                          <p className="text-theme-text text-[11px] mt-0.5 leading-snug line-clamp-2">
                            {alert.description}
                          </p>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="py-6 text-center text-theme-muted text-xs">
                    No alerts available.
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  navigate('/notifications');
                }}
                className="w-full mt-2.5 py-1.5 text-center font-semibold text-blue-500 hover:bg-theme-subtle rounded-lg transition-colors"
              >
                View all notifications &rarr;
              </button>
            </div>
          )}
        </div>

        <div className="h-6 w-px bg-theme-border mx-0.5 hidden sm:block"></div>

        {/* User Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <div
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2 cursor-pointer p-1 rounded-lg hover:bg-theme-subtle transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs ring-1 ring-blue-400/30 shadow-xs">
              {(user?.fullName || user?.email || 'U')
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>
            <div className="hidden lg:flex flex-col text-left">
              <span className="font-bold text-xs leading-tight text-theme-text truncate max-w-[130px]">
                {user?.fullName || 'Operator'}
              </span>
              <span className="text-[10px] text-theme-subtle leading-tight font-mono capitalize">
                {user?.role || 'viewer'}
              </span>
            </div>
            <span className="material-symbols-outlined text-theme-muted text-[18px]">
              keyboard_arrow_down
            </span>
          </div>

          {profileOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 bg-theme-card border border-theme-border rounded-xl shadow-xl py-1.5 z-50 animate-slide-in text-xs">
              <div className="px-3 py-2 border-b border-theme-border/60">
                <p className="font-bold text-theme-text">{user?.fullName || 'Operator'}</p>
                <p className="text-theme-muted text-[11px] truncate">{user?.email || '—'}</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/my-profile');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-theme-text hover:bg-theme-subtle transition-colors text-left font-medium"
              >
                <span className="material-symbols-outlined text-[18px] text-theme-muted">
                  account_circle
                </span>
                My Profile &amp; Sessions
              </button>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/settings');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-theme-text hover:bg-theme-subtle transition-colors text-left font-medium"
              >
                <span className="material-symbols-outlined text-[18px] text-theme-muted">
                  settings
                </span>
                Platform Settings
              </button>

              <div className="my-1 border-t border-theme-border/60"></div>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                  addToast('Signed Out', 'Terminated secure console session', 'info');
                  navigate('/login');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-rose-400 hover:bg-rose-500/10 transition-colors text-left font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
