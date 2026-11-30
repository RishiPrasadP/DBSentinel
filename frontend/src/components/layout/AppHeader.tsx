import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Environment } from '@/types';
import { useTheme, ThemeMode } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';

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
  const { user, logout } = useAuth();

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

  const handleRefresh = () => {
    setIsRefreshing(true);
    addToast('Telemetry Synchronized', 'Telemetry mesh updated across 48 nodes', 'success');
    setTimeout(() => setIsRefreshing(false), 800);
  };

  const sampleSearchHits = [
    { title: 'prod-aurora-primary-01', type: 'Server', path: '/servers' },
    { title: 'customer_billing_db', type: 'Database (PostgreSQL)', path: '/databases' },
    { title: 'sentinel-ebpf-prod-01', type: 'Agent Daemon', path: '/monitoring-agents' },
    { title: 'Replication Lag Spike (P1)', type: 'Alert', path: '/alerts-center' },
    { title: 'idx_billing_invoices_due_date', type: 'Schema Index', path: '/schema-changes' },
  ].filter(
    (item) =>
      searchQuery.trim() === '' ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.type.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <header
      className={`fixed top-0 right-0 h-16 bg-theme-sidebar border-b border-theme-border z-30 px-4 lg:px-6 flex items-center justify-between shadow-xs transition-all duration-300 ${
        collapsed ? 'left-[72px]' : 'left-0 lg:left-[260px]'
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
        <div className="relative flex items-center">
          <select
            aria-label="Select Environment"
            value={selectedEnv}
            onChange={(e) => {
              onSelectEnv(e.target.value as Environment);
              addToast('Environment Changed', `Switched context to ${e.target.value}`, 'info');
            }}
            className="bg-theme-subtle border border-theme-border rounded-lg pl-3 pr-8 py-1.5 font-semibold text-xs text-theme-text focus:outline-none focus:border-blue-500 cursor-pointer appearance-none shadow-xs"
          >
            <option value="Production (US-East)">Production (US-East)</option>
            <option value="Staging (EU-Central)">Staging (EU-Central)</option>
            <option value="DR-Cluster (AP-South)">DR-Cluster (AP-South)</option>
          </select>
          <span className="material-symbols-outlined text-theme-muted pointer-events-none absolute right-2 text-[18px]">
            expand_more
          </span>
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
                    No results found for "{searchQuery}"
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
        <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-[11px] text-emerald-400 font-semibold font-mono">
            48 Nodes Synced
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
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
              3
            </span>
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 bg-theme-card border border-theme-border rounded-xl shadow-xl p-3 z-50 animate-slide-in text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-theme-border/60">
                <span className="font-bold text-theme-text">Recent Alerts &amp; Events</span>
                <span
                  onClick={() => {
                    addToast('Notifications Cleared', 'Marked all unread alerts as read', 'success');
                    setNotificationsOpen(false);
                  }}
                  className="text-[11px] text-blue-500 font-semibold cursor-pointer hover:underline"
                >
                  Mark all read
                </span>
              </div>
              <div className="flex flex-col space-y-2 mt-2 max-h-64 overflow-y-auto">
                <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/15 transition-colors cursor-pointer">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-rose-400 text-[11px]">Critical P1 Alert</span>
                    <span className="text-theme-subtle text-[10px]">2m ago</span>
                  </div>
                  <p className="text-theme-text text-[11px] mt-0.5 leading-snug">
                    PostgreSQL replica lag reached 8.4s on prod-aurora-02
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/15 transition-colors cursor-pointer">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 text-[11px]">Resource Saturation</span>
                    <span className="text-theme-subtle text-[10px]">14m ago</span>
                  </div>
                  <p className="text-theme-text text-[11px] mt-0.5 leading-snug">
                    RAM utilization reached 88.2% on node-mongo-shard-03
                  </p>
                </div>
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
              {(user?.fullName || 'Sarah Jenkins')
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </div>
            <div className="hidden lg:flex flex-col text-left">
              <span className="font-bold text-xs leading-tight text-theme-text truncate max-w-[130px]">
                {user?.fullName || 'Dr. Sarah Jenkins'}
              </span>
              <span className="text-[10px] text-theme-subtle leading-tight font-mono capitalize">
                {user?.role || 'Super Admin'}
              </span>
            </div>
            <span className="material-symbols-outlined text-theme-muted text-[18px]">
              keyboard_arrow_down
            </span>
          </div>

          {profileOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 bg-theme-card border border-theme-border rounded-xl shadow-xl py-1.5 z-50 animate-slide-in text-xs">
              <div className="px-3 py-2 border-b border-theme-border/60">
                <p className="font-bold text-theme-text">{user?.fullName || 'Dr. Sarah Jenkins'}</p>
                <p className="text-theme-muted text-[11px] truncate">{user?.email || 's.jenkins@sentinel.internal'}</p>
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
