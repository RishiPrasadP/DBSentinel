import React from 'react';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';

export interface TimelineEvent {
  id: string;
  time: string;
  category: string;
  title: string;
  database: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export const DatabaseTimeline: React.FC<{ events?: TimelineEvent[] }> = ({
  events = [],
}) => {
  return (
    <div className="bg-theme-card border border-theme-border rounded-xl p-5 shadow-card flex flex-col justify-between">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold text-sm text-theme-text flex items-center gap-2">
            <span className="material-symbols-outlined text-theme-primary text-[18px]">
              history
            </span>
            Cluster Event &amp; Maintenance Timeline
          </h3>
          <p className="text-xs text-theme-muted mt-0.5">
            Recorded database operations, failovers, and audit events
          </p>
        </div>
        <span className="text-[11px] font-mono text-theme-subtle">
          {events.length} {events.length === 1 ? 'event' : 'events'}
        </span>
      </div>

      {events.length === 0 ? (
        <EmptyStateCard
          compact
          icon="history"
          title="No Activity Recorded Yet"
          description="Events and operational history will appear as you register and monitor databases and servers."
        />
      ) : (
        <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-theme-border">
          {events.map((evt) => (
            <div key={evt.id} className="relative group">
              <span
                className={`absolute -left-6 top-1 w-3 h-3 rounded-full border-2 border-theme-card ${
                  evt.severity === 'critical'
                    ? 'bg-rose-500'
                    : evt.severity === 'high'
                    ? 'bg-amber-500'
                    : evt.severity === 'medium'
                    ? 'bg-blue-500'
                    : 'bg-emerald-500'
                }`}
              />

              <div className="bg-theme-subtle/50 hover:bg-theme-subtle p-3 rounded-lg border border-theme-border/50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                  <span className="font-bold text-theme-text text-xs">{evt.title}</span>
                  <span className="text-theme-subtle font-mono text-[10px]">{evt.time}</span>
                </div>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-theme-muted">
                  <span>
                    Target: <strong className="text-theme-text font-mono">{evt.database}</strong>
                  </span>
                  <span className="capitalize px-1.5 py-0.2 rounded bg-theme-card border border-theme-border text-[10px] font-semibold">
                    {evt.category}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
