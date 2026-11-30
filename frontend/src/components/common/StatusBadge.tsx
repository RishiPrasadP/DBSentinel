import React from 'react';
import { NodeHealth, AlertSeverity } from '@/types';

type BadgeStatus = NodeHealth | AlertSeverity | 'active' | 'suspended' | 'syncing' | 'completed' | 'blocked' | 'running';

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

  let bgClass = 'bg-surface-container text-on-surface-variant border-outline-variant/50';
  let dotClass = 'bg-outline';

  if (['healthy', 'active', 'completed', 'optimal'].includes(normalized)) {
    bgClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    dotClass = 'bg-emerald-500';
  } else if (['warning', 'medium', 'degraded', 'syncing'].includes(normalized)) {
    bgClass = 'bg-amber-50 text-amber-700 border-amber-200';
    dotClass = 'bg-amber-500';
  } else if (['critical', 'high', 'blocked', 'error', 'locked'].includes(normalized)) {
    bgClass = 'bg-red-50 text-red-700 border-red-200';
    dotClass = 'bg-red-500';
  } else if (['info', 'low', 'running'].includes(normalized)) {
    bgClass = 'bg-blue-50 text-blue-700 border-blue-200';
    dotClass = 'bg-blue-500';
  } else if (['offline', 'suspended'].includes(normalized)) {
    bgClass = 'bg-slate-100 text-slate-600 border-slate-200';
    dotClass = 'bg-slate-400';
  }

  const displayText = label || status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-label-md font-semibold ${
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${bgClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`}></span>
      <span>{displayText}</span>
    </span>
  );
};
