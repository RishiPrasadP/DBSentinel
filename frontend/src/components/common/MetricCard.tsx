import React from 'react';
import { Sparkline } from '@/components/charts/Sparkline';

export interface MetricCardProps {
  title: string;
  value: string | number;
  subValue?: string;
  change?: string;
  trend?: 'up' | 'down' | 'neutral';
  comparisonPeriod?: string;
  icon: string;
  sparklineData?: number[];
  progressPercent?: number;
  status?: 'optimal' | 'warning' | 'critical' | 'normal';
  colorScheme?: 'blue' | 'green' | 'amber' | 'red' | 'purple';
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subValue,
  change,
  trend = 'neutral',
  comparisonPeriod = 'vs last 24h',
  icon,
  sparklineData,
  progressPercent,
  status = 'normal',
  colorScheme = 'blue',
  onClick,
}) => {
  const colorMap = {
    blue: {
      iconBg: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
      spark: '#3B82F6',
      progress: 'bg-blue-500',
    },
    green: {
      iconBg: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
      spark: '#10B981',
      progress: 'bg-emerald-500',
    },
    amber: {
      iconBg: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
      spark: '#F59E0B',
      progress: 'bg-amber-500',
    },
    red: {
      iconBg: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
      spark: '#EF4444',
      progress: 'bg-rose-500',
    },
    purple: {
      iconBg: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
      spark: '#8B5CF6',
      progress: 'bg-purple-500',
    },
  };

  const activeColor = colorMap[colorScheme] || colorMap.blue;

  const defaultSpark = sparklineData || [12, 14, 18, 16, 22, 20, 26, 24, 28, 32];

  return (
    <div
      onClick={onClick}
      className={`relative overflow-hidden bg-theme-card border border-theme-border rounded-xl p-4 lg:p-5 shadow-card hover:shadow-card-hover transition-all duration-200 flex flex-col justify-between group ${
        onClick ? 'cursor-pointer hover:border-blue-500/40' : ''
      }`}
    >
      {/* Top row: Title + Status Dot + Icon */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          {status !== 'normal' && (
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                status === 'optimal'
                  ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                  : status === 'warning'
                  ? 'bg-amber-500 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.5)]'
                  : 'bg-rose-500 animate-ping'
              }`}
            />
          )}
          <span className="font-semibold text-xs text-theme-muted uppercase tracking-wider truncate">
            {title}
          </span>
        </div>

        <div
          className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-105 ${activeColor.iconBg}`}
        >
          <span className="material-symbols-outlined text-[18px]">{icon}</span>
        </div>
      </div>

      {/* Middle row: Headline metric + sparkline */}
      <div className="flex items-end justify-between gap-3 my-1">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-bold text-2xl lg:text-[28px] text-theme-text leading-none tabular-nums tracking-tight">
              {value}
            </span>
            {subValue && (
              <span className="text-xs text-theme-subtle font-mono tabular-nums">
                {subValue}
              </span>
            )}
          </div>
        </div>

        {/* Small trend sparkline */}
        <div className="w-24 h-8 flex-shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
          <Sparkline data={defaultSpark} color={activeColor.spark} height={32} />
        </div>
      </div>

      {/* Optional Progress Bar */}
      {progressPercent !== undefined && (
        <div className="w-full bg-theme-subtle h-1.5 rounded-full mt-2.5 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${activeColor.progress}`}
            style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
          />
        </div>
      )}

      {/* Bottom row: Delta comparison */}
      {change && (
        <div className="flex items-center justify-between text-[11px] mt-3 pt-2.5 border-t border-theme-border/60">
          <div className="flex items-center gap-1 font-semibold">
            {trend === 'up' && (
              <span className="material-symbols-outlined text-[14px] text-emerald-500">
                trending_up
              </span>
            )}
            {trend === 'down' && (
              <span className="material-symbols-outlined text-[14px] text-rose-500">
                trending_down
              </span>
            )}
            <span
              className={
                trend === 'up'
                  ? 'text-emerald-500'
                  : trend === 'down'
                  ? 'text-rose-500'
                  : 'text-theme-muted'
              }
            >
              {change}
            </span>
          </div>
          <span className="text-theme-subtle truncate">{comparisonPeriod}</span>
        </div>
      )}
    </div>
  );
};
