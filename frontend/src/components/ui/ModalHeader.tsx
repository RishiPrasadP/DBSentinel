import React from 'react';

export interface ModalHeaderProps {
  title: string;
  subtitle?: string;
  icon?: string;
  iconColorClass?: string;
  badge?: React.ReactNode;
  onClose?: () => void;
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  title,
  subtitle,
  icon,
  iconColorClass = 'bg-blue-500/15 border-blue-500/30 text-blue-600 dark:text-blue-400',
  badge,
  onClose,
}) => {
  return (
    <div className="px-4 sm:px-6 py-4 border-b border-theme-border bg-theme-sidebar flex items-start sm:items-center justify-between gap-3 flex-shrink-0">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        {icon && (
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 ${iconColorClass}`}
          >
            <span className="material-symbols-outlined text-[20px]">{icon}</span>
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-theme-text leading-snug truncate">
              {title}
            </h2>
            {badge}
          </div>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-theme-muted mt-0.5 leading-snug">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="w-8 h-8 rounded-lg border border-transparent hover:border-theme-border text-theme-muted hover:text-theme-text hover:bg-theme-subtle flex items-center justify-center transition-colors flex-shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <span className="material-symbols-outlined text-[19px]">close</span>
        </button>
      )}
    </div>
  );
};
