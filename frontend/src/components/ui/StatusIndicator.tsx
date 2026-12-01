import React from 'react';

export type IndicatorTone = 'success' | 'warning' | 'critical' | 'info' | 'neutral';

export interface StatusIndicatorProps {
  tone?: IndicatorTone;
  label: string;
  detail?: string;
  pulse?: boolean;
  size?: 'sm' | 'md';
}

const TONE_MAP: Record<IndicatorTone, { dot: string; badge: string }> = {
  success: {
    dot: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]',
    badge:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  },
  warning: {
    dot: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.65)]',
    badge:
      'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/30',
  },
  critical: {
    dot: 'bg-rose-500 shadow-[0_0_8px_rgba(239,68,68,0.65)]',
    badge:
      'bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/30',
  },
  info: {
    dot: 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.65)]',
    badge:
      'bg-blue-500/12 text-blue-700 dark:text-blue-400 border-blue-500/30',
  },
  neutral: {
    dot: 'bg-slate-400',
    badge:
      'bg-theme-subtle text-theme-muted border-theme-border',
  },
};

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  tone = 'neutral',
  label,
  detail,
  pulse = false,
  size = 'md',
}) => {
  const styles = TONE_MAP[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${styles.badge}`}
      title={detail}
    >
      <span
        className={`w-2 h-2 rounded-full flex-shrink-0 ${styles.dot} ${
          pulse ? 'animate-pulse' : ''
        }`}
      />
      <span>{label}</span>
    </span>
  );
};
