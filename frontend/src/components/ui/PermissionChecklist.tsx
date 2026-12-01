import React from 'react';

export interface PermissionChecklistItem {
  permission: string;
  granted: boolean;
  description: string;
  requiredFor?: string;
  recommendedReadOnly?: boolean;
}

export interface PermissionChecklistProps {
  items: PermissionChecklistItem[];
  title?: string;
}

export const PermissionChecklist: React.FC<PermissionChecklistProps> = ({
  items,
  title = 'Privilege & Least-Privilege Checklist',
}) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-theme-text">{title}</span>
        <span className="text-[11px] text-theme-muted">
          {items.filter((i) => i.granted).length} / {items.length} granted
        </span>
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const isReadOnlyGood = !item.granted && item.recommendedReadOnly;
          return (
            <div
              key={item.permission}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-theme-base border border-theme-border"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`material-symbols-outlined text-[18px] mt-0.5 flex-shrink-0 ${
                    item.granted
                      ? 'text-emerald-500'
                      : isReadOnlyGood
                      ? 'text-blue-500'
                      : 'text-amber-500'
                  }`}
                >
                  {item.granted
                    ? 'verified_user'
                    : isReadOnlyGood
                    ? 'shield'
                    : 'gpp_maybe'}
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-xs text-theme-text font-mono">
                    {item.permission}
                  </div>
                  <p className="text-[11px] text-theme-muted mt-0.5 leading-snug">
                    {item.description}
                  </p>
                  {item.requiredFor && (
                    <span className="text-[10px] text-theme-subtle block mt-0.5">
                      Scope: {item.requiredFor}
                    </span>
                  )}
                </div>
              </div>

              <span
                className={`self-start sm:self-center flex-shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  item.granted
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                    : isReadOnlyGood
                    ? 'bg-blue-500/12 text-blue-700 dark:text-blue-400 border-blue-500/30'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/30'
                }`}
              >
                {item.granted
                  ? 'Granted'
                  : isReadOnlyGood
                  ? 'Omitted (Safe)'
                  : 'Missing'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
