import React from 'react';
import { NodeHealth, AlertSeverity } from '@/types';

type BadgeStatus =
  | NodeHealth
  | AlertSeverity
  | 'active'
  | 'suspended'
  | 'syncing'
  | 'completed'
  | 'blocked'
  | 'running'
  | 'pending';

interface StatusBadgeProps {
  status: BadgeStatus | string;
  label?: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  size = 'md',
}) => {
  const normalized = status.toLowerCase();

  let bgClass = 'bg-theme-subtle text-theme-muted border-theme-border';
  let dotClass = 'bg-slate-400';

  if (['healthy', 'active', 'completed', 'optimal', 'connected', 'remediated'].includes(normalized)) {
    bgClass =
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
    dotClass = 'bg-emerald-500';
  } else if (['warning', 'medium', 'degraded', 'syncing', 'pending', 'acknowledged'].includes(normalized)) {
    bgClass =
      'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/30';
    dotClass = 'bg-amber-500';
  } else if (['critical', 'high', 'blocked', 'error', 'locked', 'failed'].includes(normalized)) {
    bgClass =
      'bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/30';
    dotClass = 'bg-rose-500';
  } else if (['info', 'low', 'running'].includes(normalized)) {
    bgClass =
      'bg-blue-500/12 text-blue-700 dark:text-blue-400 border-blue-500/30';
    dotClass = 'bg-blue-500';
  } else if (['offline', 'suspended', 'disconnected', 'resolved'].includes(normalized)) {
    bgClass = 'bg-theme-subtle text-theme-muted border-theme-border';
    dotClass = 'bg-slate-400';
  }

  const displayText = label || status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${bgClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotClass}`} />
      <span>{displayText}</span>
    </span>
  );
};
