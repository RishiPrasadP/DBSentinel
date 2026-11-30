import React, { useState } from 'react';
import { useTheme } from '@/context/ThemeContext';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';

interface ConnectionPoint {
  time: string;
  successful: number;
  rejected: number;
  waitingLocks: number;
}

const connectionData: ConnectionPoint[] = [
  { time: '18:50', successful: 1320, rejected: 4, waitingLocks: 18 },
  { time: '18:55', successful: 1410, rejected: 2, waitingLocks: 14 },
  { time: '19:00', successful: 1380, rejected: 8, waitingLocks: 26 },
  { time: '19:05', successful: 1540, rejected: 14, waitingLocks: 38 },
  { time: '19:10', successful: 1490, rejected: 6, waitingLocks: 22 },
  { time: '19:15', successful: 1420, rejected: 3, waitingLocks: 15 },
  { time: '19:20', successful: 1460, rejected: 5, waitingLocks: 19 },
];

export const ConnectionStackedChart: React.FC = () => {
  const { colors, isDark } = useTheme();
  const [data] = useState<ConnectionPoint[]>(connectionData);

  return (
    <div className="bg-theme-card border border-theme-border rounded-xl p-5 shadow-card flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="font-bold text-sm text-theme-text flex items-center gap-2">
            <span className="material-symbols-outlined text-theme-primary text-[18px]">
              stacked_line_chart
            </span>
            Connection State &amp; Lock Saturation
          </h3>
          <p className="text-xs text-theme-muted mt-0.5">
            Active connections stacked against connection pool rejections and wait locks
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="flex items-center gap-1.5 text-blue-500 font-semibold">
            <span className="w-2 h-2 rounded-xs bg-blue-500"></span>
            Established
          </span>
          <span className="flex items-center gap-1.5 text-amber-500 font-semibold">
            <span className="w-2 h-2 rounded-xs bg-amber-500"></span>
            Lock Wait
          </span>
          <span className="flex items-center gap-1.5 text-rose-500 font-semibold">
            <span className="w-2 h-2 rounded-xs bg-rose-500"></span>
            Rejected
          </span>
        </div>
      </div>

      <div className="h-56 mt-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <defs>
              <linearGradient id="connSuccessGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="connLockGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.5} />
                <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="connRejectGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#EF4444" stopOpacity={0.6} />
                <stop offset="95%" stopColor="#EF4444" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="time" stroke={colors.textMuted} fontSize={11} />
            <YAxis stroke={colors.textMuted} fontSize={11} domain={[0, 1800]} />
            <Tooltip
              contentStyle={{
                backgroundColor: colors.tooltipBg,
                borderRadius: '8px',
                border: `1px solid ${colors.tooltipBorder}`,
                color: colors.textPrimary,
                fontSize: '12px',
              }}
            />
            <Area
              type="monotone"
              dataKey="successful"
              stackId="1"
              stroke="#3B82F6"
              strokeWidth={2}
              fill="url(#connSuccessGrad)"
            />
            <Area
              type="monotone"
              dataKey="waitingLocks"
              stackId="1"
              stroke="#F59E0B"
              strokeWidth={2}
              fill="url(#connLockGrad)"
            />
            <Area
              type="monotone"
              dataKey="rejected"
              stackId="1"
              stroke="#EF4444"
              strokeWidth={2}
              fill="url(#connRejectGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center justify-between text-[11px] text-theme-muted pt-3 border-t border-theme-border/60">
        <span>Connection rejection rate: <strong>0.04%</strong> (Optimal)</span>
        <span className="text-emerald-500 font-semibold">Zero connection pool leaks</span>
      </div>
    </div>
  );
};
