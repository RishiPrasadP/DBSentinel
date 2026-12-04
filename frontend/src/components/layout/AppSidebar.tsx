import React from 'react';
import { NavLink } from 'react-router-dom';
import { NavSection } from '@/types';

interface AppSidebarProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const navSections: NavSection[] = [
  {
    title: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
      { id: 'live-monitoring', label: 'Live Monitoring', path: '/live-monitoring', icon: 'monitoring' },
      { id: 'alerts-center', label: 'Alerts Center', path: '/alerts-center', icon: 'notifications_active' },
    ],
  },
  {
    title: 'INFRASTRUCTURE',
    items: [
      { id: 'servers', label: 'Servers', path: '/servers', icon: 'dns' },
      { id: 'databases', label: 'Databases', path: '/databases', icon: 'database' },
      { id: 'explorer', label: 'Database Explorer', path: '/explorer', icon: 'explore' },
      { id: 'monitoring-agents', label: 'Monitoring Agents', path: '/monitoring-agents', icon: 'memory' },
    ],
  },
  {
    title: 'DATABASE MANAGEMENT',
    items: [
      { id: 'database-users', label: 'Database Users', path: '/database-users', icon: 'group' },
      { id: 'roles-permissions', label: 'Roles & Permissions', path: '/roles-permissions', icon: 'lock_person' },
      { id: 'schema-changes', label: 'Schema Changes', path: '/schema-changes', icon: 'schema' },
    ],
  },
  {
    title: 'SECURITY & AUDIT',
    items: [
      { id: 'security-center', label: 'Security Center', path: '/security-center', icon: 'verified_user' },
      { id: 'activity-logs', label: 'Activity Logs', path: '/activity-logs', icon: 'receipt_long' },
      { id: 'reports', label: 'Reports', path: '/reports', icon: 'description' },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { id: 'platform-users', label: 'Platform Users', path: '/platform-users', icon: 'manage_accounts' },
      { id: 'notifications', label: 'Notifications', path: '/notifications', icon: 'notifications' },
      { id: 'settings', label: 'Settings', path: '/settings', icon: 'settings' },
      { id: 'my-profile', label: 'My Profile', path: '/my-profile', icon: 'account_circle' },
    ],
  },
];

export const AppSidebar: React.FC<AppSidebarProps> = ({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) => {
  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Persistent Sidebar */}
      <aside
        className={`fixed left-0 top-0 h-full bg-theme-sidebar border-r border-theme-border z-40 lg:z-30 flex flex-col justify-between transition-all duration-300 ease-in-out select-none ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        } ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Logo Header */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-theme-border flex-shrink-0">
            <NavLink to="/dashboard" className="flex items-center gap-2.5 overflow-hidden group">
              <div className="w-8 h-8 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                <img
                  src="/logo.svg"
                  alt="DBSentinel Logo"
                  className="h-6 w-6 object-contain"
                  onError={(e) => {
                    // Fallback to text icon if SVG fails
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              </div>
              {!collapsed && (
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[16px] leading-tight text-theme-text font-bold tracking-tight">
                      DBSentinel
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20 uppercase tracking-wide">
                      v2.4
                    </span>
                  </div>
                  <span className="text-[10px] text-theme-muted font-medium tracking-tight">
                    Enterprise Observability
                  </span>
                </div>
              )}
            </NavLink>

            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden lg:flex w-7 h-7 items-center justify-center rounded-md text-theme-muted hover:text-theme-text hover:bg-theme-card border border-transparent hover:border-theme-border transition-all"
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {collapsed ? 'chevron_right' : 'chevron_left'}
                </span>
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col px-3 py-3 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
            {navSections.map((section) => (
              <div key={section.title} className="flex flex-col space-y-1">
                {!collapsed ? (
                  <span className="text-[10px] uppercase font-bold text-theme-muted/70 px-2 tracking-wider mb-0.5">
                    {section.title}
                  </span>
                ) : (
                  <div className="h-[1px] bg-theme-border/50 mx-2 my-1" />
                )}

                {section.items.map((item) => (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    onClick={onCloseMobile}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `relative flex items-center ${
                        collapsed ? 'justify-center px-0 h-10 w-10 mx-auto' : 'px-3 py-2 justify-between'
                      } rounded-lg text-xs font-medium transition-all group ${
                        isActive
                          ? 'bg-blue-600/15 text-blue-500 font-semibold border border-blue-500/25 shadow-xs'
                          : 'text-theme-muted hover:text-theme-text hover:bg-theme-card/70 hover:border-theme-border/50'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <div className="flex items-center min-w-0 gap-2.5">
                          <span
                            className={`material-symbols-outlined text-[19px] transition-colors ${
                              isActive
                                ? 'text-blue-500 fill-1'
                                : 'text-theme-muted group-hover:text-theme-text'
                            }`}
                          >
                            {item.icon}
                          </span>
                          {!collapsed && (
                            <span className="truncate tracking-normal">{item.label}</span>
                          )}
                        </div>

                        {!collapsed && item.badge !== undefined && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isActive
                                ? 'bg-blue-600 text-white'
                                : 'bg-theme-border text-theme-muted'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}

                        {/* Collapsed dot for badges */}
                        {collapsed && item.badge !== undefined && (
                          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500" />
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </div>

        {/* Footer Telemetry Mesh Status */}
        <div className="p-3 border-t border-theme-border flex items-center justify-between text-theme-muted flex-shrink-0 bg-theme-sidebar/80">
          {!collapsed ? (
            <>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                <div className="flex flex-col">
                  <span className="text-[11px] text-theme-text font-medium tabular-nums">
                    DBSentinel Engine
                  </span>
                  <span className="text-[9px] text-theme-muted">Telemetry Mesh Ready</span>
                </div>
              </div>
              <span className="material-symbols-outlined text-[16px] text-blue-500">
                speed
              </span>
            </>
          ) : (
            <span
              className="material-symbols-outlined text-[18px] text-blue-500 mx-auto"
              title="DBSentinel Telemetry Mesh Ready"
            >
              speed
            </span>
          )}
        </div>
      </aside>
    </>
  );
};
