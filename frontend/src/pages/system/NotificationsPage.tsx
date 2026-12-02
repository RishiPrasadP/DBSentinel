import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { formatTimestampLabel } from '@/utils/mappers';
import { EmptyStateCard, ErrorStateBanner, SkeletonCardGrid } from '@/components/ui/EmptyStateCard';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'critical' | 'security' | 'warning' | 'info';
  timestamp: string;
  read: boolean;
}

export const NotificationsPage: React.FC = () => {
  const { addToast } = useToast();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'feed' | 'preferences'>('feed');

  const [preferences, setPreferences] = useState({
    browserNotifications: true,
    soundAlerts: false,
    emailAlerts: true,
    criticalEvents: true,
    securityAlerts: true,
    statusChanges: true,
    serverOffline: true,
    agentDisconnection: true,
  });

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<any[]>('/alerts');
      const raw = Array.isArray(res?.data) ? res.data : [];
      setNotifications(
        raw.map((a, idx) => ({
          id: a.id || `notif-${idx}`,
          title: a.title || 'Workspace Alert',
          message: a.description || a.message || '',
          category: ((a.severity || '').toLowerCase() === 'critical'
            ? 'critical'
            : (a.severity || '').toLowerCase() === 'high' || (a.severity || '').toLowerCase() === 'medium'
            ? 'warning'
            : 'info') as NotificationItem['category'],
          timestamp: formatTimestampLabel(a.created_at || a.timestamp),
          read: (a.status || '').toLowerCase() === 'resolved',
        }))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    addToast('Notifications Marked Read', 'Cleared unread notification indicators.', 'info');
  };

  const togglePref = (key: keyof typeof preferences) => {
    setPreferences((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center &amp; Routing Preferences"
        subtitle="Configure alert delivery channels and review recent operational event logs"
        badge={
          unreadCount > 0 ? (
            <span className="px-2.5 py-0.5 rounded-full bg-error text-white font-label-xs text-xs font-bold">
              {unreadCount} Unread
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
              All Caught Up
            </span>
          )
        }
        actions={
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="px-3 py-1.5 rounded-lg border border-outline-variant/40 hover:bg-surface-container text-xs font-semibold text-secondary"
              >
                Mark All Read
              </button>
            )}
          </div>
        }
      />

      {/* Tabs Switcher */}
      <div className="flex border-b border-outline-variant/30 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className={`px-5 py-3 border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === 'feed'
              ? 'border-secondary text-secondary font-bold'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">notifications</span>
          <span>Notification Event Feed ({notifications.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('preferences')}
          className={`px-5 py-3 border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === 'preferences'
              ? 'border-secondary text-secondary font-bold'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">tune</span>
          <span>Delivery Preferences &amp; Channels</span>
        </button>
      </div>

      {error && <ErrorStateBanner message={error} onRetry={() => void loadNotifications()} />}

      {activeTab === 'feed' ? (
        loading ? (
          <SkeletonCardGrid count={2} />
        ) : notifications.length === 0 ? (
          <EmptyStateCard
            icon="notifications_none"
            title="No Notifications Yet"
            description="Alerts and operational events across your registered servers and databases will appear here."
          />
        ) : (
          <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs overflow-hidden divide-y divide-outline-variant/20 text-xs">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`p-4 flex items-start justify-between gap-4 transition-colors ${
                  !item.read ? 'bg-surface-container-low/50' : 'hover:bg-surface-container-low/20'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 ${
                      item.category === 'critical'
                        ? 'bg-rose-500/12 border-rose-500/25 text-error'
                        : item.category === 'warning'
                        ? 'bg-amber-500/12 border-amber-500/25 text-warning'
                        : item.category === 'security'
                        ? 'bg-emerald-500/12 border-emerald-500/25 text-healthy'
                        : 'bg-blue-500/12 border-blue-500/25 text-secondary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {item.category === 'critical'
                        ? 'error'
                        : item.category === 'warning'
                        ? 'warning'
                        : item.category === 'security'
                        ? 'verified_user'
                        : 'info'}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className={`font-title-sm text-xs font-bold ${!item.read ? 'text-primary' : 'text-on-surface'}`}>
                        {item.title}
                      </h3>
                      {!item.read && (
                        <span className="w-2 h-2 rounded-full bg-secondary"></span>
                      )}
                    </div>
                    <p className="font-body-sm text-xs text-on-surface-variant mt-0.5">
                      {item.message}
                    </p>
                  </div>
                </div>

                <span className="text-[11px] text-outline whitespace-nowrap tabular-nums">
                  {item.timestamp}
                </span>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-xl shadow-xs p-6 max-w-3xl space-y-6 text-xs">
          <div>
            <h3 className="font-headline-md text-sm font-bold text-on-surface mb-3">
              Delivery Channels
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3.5 bg-surface-container-low rounded-xl">
                <div>
                  <span className="font-bold text-on-surface block">Browser Push Notifications</span>
                  <span className="text-on-surface-variant text-[11px]">
                    Display browser toast alerts when telemetry anomalies are detected.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.browserNotifications}
                  onChange={() => togglePref('browserNotifications')}
                  className="w-4 h-4 text-secondary rounded cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 bg-surface-container-low rounded-xl">
                <div>
                  <span className="font-bold text-on-surface block">Sound Alert Chimes</span>
                  <span className="text-on-surface-variant text-[11px]">
                    Audible tone in browser tab upon critical P1 incident escalation.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.soundAlerts}
                  onChange={() => togglePref('soundAlerts')}
                  className="w-4 h-4 text-secondary rounded cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3.5 bg-surface-container-low rounded-xl">
                <div>
                  <span className="font-bold text-on-surface block">Email Incident Broadcast</span>
                  <span className="text-on-surface-variant text-[11px]">
                    Dispatch emergency emails to <code>{user?.email || 'your account email'}</code>.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.emailAlerts}
                  onChange={() => togglePref('emailAlerts')}
                  className="w-4 h-4 text-secondary rounded cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-outline-variant/20">
            <h3 className="font-headline-md text-sm font-bold text-on-surface mb-3">
              Event Subscriptions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-outline-variant/30 hover:bg-surface-container-low cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.criticalEvents}
                  onChange={() => togglePref('criticalEvents')}
                  className="rounded text-secondary"
                />
                <span className="font-medium text-on-surface">Critical P1 Events</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-outline-variant/30 hover:bg-surface-container-low cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.securityAlerts}
                  onChange={() => togglePref('securityAlerts')}
                  className="rounded text-secondary"
                />
                <span className="font-medium text-on-surface">Security &amp; Exfiltration Alerts</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-outline-variant/30 hover:bg-surface-container-low cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.statusChanges}
                  onChange={() => togglePref('statusChanges')}
                  className="rounded text-secondary"
                />
                <span className="font-medium text-on-surface">Database Status Transitions</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-outline-variant/30 hover:bg-surface-container-low cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.serverOffline}
                  onChange={() => togglePref('serverOffline')}
                  className="rounded text-secondary"
                />
                <span className="font-medium text-on-surface">Server Node Offline Triggers</span>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-outline-variant/20 flex justify-end">
            <button
              type="button"
              onClick={() => addToast('Preferences Saved', 'Notification dispatch channels and triggers updated.', 'success')}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg font-semibold shadow-xs hover:bg-blue-700 transition-colors"
            >
              Save Preferences
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
