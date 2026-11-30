import React, { useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hours = Array.from({ length: 24 }, (_, i) => i);

// Generate realistic load matrix (7 x 24)
const generateHeatmapData = () => {
  return days.map((day, dIdx) => {
    return hours.map((hour) => {
      // Business hours (9 to 18) and weekdays have higher query intensity
      const isWeekday = dIdx < 5;
      const isPeakHour = hour >= 9 && hour <= 18;
      const base = isWeekday ? (isPeakHour ? 65 : 25) : 15;
      const jitter = Math.floor(Math.sin(hour * 0.5) * 15 + Math.random() * 20);
      const intensity = Math.min(100, Math.max(5, base + jitter));
      return {
        day,
        hour,
        queries: intensity * 180 + Math.floor(Math.random() * 200),
        intensity, // 0 to 100
      };
    });
  });
};

export const QueryHeatmap: React.FC = () => {
  const { isDark } = useTheme();
  const [data] = useState(generateHeatmapData);
  const [hoveredCell, setHoveredCell] = useState<{
    day: string;
    hour: number;
    queries: number;
  } | null>(null);

  const getCellColor = (intensity: number) => {
    if (isDark) {
      if (intensity > 75) return 'bg-blue-500 hover:ring-1 hover:ring-white';
      if (intensity > 50) return 'bg-blue-600/80';
      if (intensity > 25) return 'bg-blue-800/50';
      return 'bg-slate-800/60';
    } else {
      if (intensity > 75) return 'bg-blue-600 hover:ring-1 hover:ring-slate-900';
      if (intensity > 50) return 'bg-blue-400';
      if (intensity > 25) return 'bg-blue-200';
      return 'bg-slate-100';
    }
  };

  return (
    <div className="bg-theme-card border border-theme-border rounded-xl p-5 shadow-card flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="font-bold text-sm text-theme-text flex items-center gap-2">
            <span className="material-symbols-outlined text-theme-primary text-[18px]">
              grid_view
            </span>
            Query Traffic Density Heatmap (24h × 7d)
          </h3>
          <p className="text-xs text-theme-muted mt-0.5">
            Distributed execution density across peak operational hours
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-2 text-[10px] text-theme-muted">
          <span>Low</span>
          <div className="flex gap-1">
            <div className={`w-3 h-3 rounded-xs ${isDark ? 'bg-slate-800/60' : 'bg-slate-100'}`} />
            <div className={`w-3 h-3 rounded-xs ${isDark ? 'bg-blue-800/50' : 'bg-blue-200'}`} />
            <div className={`w-3 h-3 rounded-xs ${isDark ? 'bg-blue-600/80' : 'bg-blue-400'}`} />
            <div className={`w-3 h-3 rounded-xs ${isDark ? 'bg-blue-500' : 'bg-blue-600'}`} />
          </div>
          <span>Peak</span>
        </div>
      </div>

      {/* Grid container */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[620px]">
          {/* Hour labels */}
          <div className="grid grid-cols-[40px_repeat(24,1fr)] gap-1 mb-1 text-[10px] text-theme-subtle font-mono text-center">
            <div></div>
            {hours.map((h) => (
              <div key={h} className="truncate">
                {h % 3 === 0 ? `${h}h` : ''}
              </div>
            ))}
          </div>

          {/* Days rows */}
          <div className="space-y-1">
            {data.map((dayRow, dIdx) => (
              <div key={dIdx} className="grid grid-cols-[40px_repeat(24,1fr)] gap-1 items-center">
                <span className="text-[11px] font-semibold text-theme-muted">{days[dIdx]}</span>
                {dayRow.map((cell) => (
                  <div
                    key={cell.hour}
                    onMouseEnter={() =>
                      setHoveredCell({
                        day: cell.day,
                        hour: cell.hour,
                        queries: cell.queries,
                      })
                    }
                    onMouseLeave={() => setHoveredCell(null)}
                    className={`h-4 rounded-xs transition-transform duration-100 cursor-pointer ${getCellColor(
                      cell.intensity
                    )}`}
                    title={`${cell.day} ${cell.hour}:00 — ${cell.queries.toLocaleString()} queries`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tooltip feedback footer */}
      <div className="h-6 mt-3 pt-2 border-t border-theme-border/60 flex items-center justify-between text-[11px] text-theme-muted font-mono">
        {hoveredCell ? (
          <span className="text-theme-primary font-semibold">
            {hoveredCell.day} at {hoveredCell.hour}:00 &rarr;{' '}
            <strong className="text-theme-text">{hoveredCell.queries.toLocaleString()}</strong> queries executed
          </span>
        ) : (
          <span className="text-theme-subtle">Hover over any cell to view hourly transaction load</span>
        )}
        <span className="text-theme-subtle text-[10px]">Auto-aggregated across 184 databases</span>
      </div>
    </div>
  );
};
