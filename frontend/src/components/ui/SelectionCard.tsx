import React from 'react';

export interface SelectionCardProps {
  selected: boolean;
  onClick: () => void;
  title: string;
  subtitle?: string;
  description?: string;
  icon?: string;
  badge?: string;
  disabled?: boolean;
}

export const SelectionCard: React.FC<SelectionCardProps> = ({
  selected,
  onClick,
  title,
  subtitle,
  description,
  icon,
  badge,
  disabled = false,
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      className={`w-full p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
        selected
          ? 'border-blue-500 bg-blue-500/12 text-theme-text shadow-sm ring-1 ring-blue-500/40'
          : 'border-theme-border bg-theme-base hover:bg-theme-subtle hover:border-theme-muted/50 text-theme-text'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <div className="flex items-center gap-2 min-w-0">
          {icon && (
            <span
              className={`material-symbols-outlined text-[18px] flex-shrink-0 ${
                selected ? 'text-blue-500' : 'text-theme-muted'
              }`}
            >
              {icon}
            </span>
          )}
          <span
            className={`font-bold text-xs truncate ${
              selected ? 'text-blue-600 dark:text-blue-400' : 'text-theme-text'
            }`}
          >
            {title}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {badge && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-theme-card border border-theme-border text-theme-muted">
              {badge}
            </span>
          )}
          <span
            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
              selected
                ? 'border-blue-500 bg-blue-500 text-white'
                : 'border-theme-border bg-theme-card'
            }`}
          >
            {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
          </span>
        </div>
      </div>

      {subtitle && (
        <span className="text-[11px] font-mono text-theme-muted">{subtitle}</span>
      )}
      {description && (
        <p className="text-[11px] text-theme-muted leading-relaxed">{description}</p>
      )}
    </button>
  );
};
