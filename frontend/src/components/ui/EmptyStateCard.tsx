import React from 'react';

export interface EmptyStateAction {
  label: string;
  icon?: string;
  onClick: () => void;
}

export interface EmptyStateCardProps {
  icon?: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  compact?: boolean;
}

export const EmptyStateCard: React.FC<EmptyStateCardProps> = ({
  icon = 'analytics',
  title,
  description,
  action,
  primaryAction,
  secondaryAction,
  compact = false,
}) => {
  return (
    <div
      className={`border border-dashed border-theme-border bg-theme-base/60 rounded-xl flex flex-col items-center justify-center text-center ${
        compact ? 'py-8 px-4' : 'py-12 px-6'
      }`}
    >
      <div className="w-11 h-11 rounded-2xl bg-blue-500/12 border border-blue-500/25 text-blue-500 flex items-center justify-center mb-3">
        <span className="material-symbols-outlined text-[22px]">{icon}</span>
      </div>
      <h4 className="text-sm font-bold text-theme-text">{title}</h4>
      <p className="text-xs text-theme-muted mt-1 max-w-md leading-relaxed">
        {description}
      </p>
      {(action || primaryAction || secondaryAction) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {action}
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-all"
            >
              {primaryAction.icon && (
                <span className="material-symbols-outlined text-[16px]">
                  {primaryAction.icon}
                </span>
              )}
              <span>{primaryAction.label}</span>
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-theme-border hover:bg-theme-card text-theme-text rounded-lg text-xs font-semibold transition-all"
            >
              {secondaryAction.icon && (
                <span className="material-symbols-outlined text-[16px]">
                  {secondaryAction.icon}
                </span>
              )}
              <span>{secondaryAction.label}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const ErrorStateBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
    <div className="flex items-start gap-2.5">
      <span className="material-symbols-outlined text-[20px] text-rose-500 flex-shrink-0">
        error_outline
      </span>
      <div>
        <span className="font-bold text-rose-600 dark:text-rose-400 block">
          Unable to Load Live Telemetry
        </span>
        <span className="text-theme-muted">{message}</span>
      </div>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs flex items-center gap-1.5 self-start sm:self-center flex-shrink-0"
      >
        <span className="material-symbols-outlined text-[15px]">refresh</span>
        <span>Retry</span>
      </button>
    )}
  </div>
);

export const SkeletonCardGrid: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="bg-theme-card border border-theme-border rounded-xl p-5 h-32 flex flex-col justify-between"
      >
        <div className="flex justify-between items-center">
          <div className="h-3 w-24 rounded bg-theme-subtle" />
          <div className="h-8 w-8 rounded-lg bg-theme-subtle" />
        </div>
        <div className="h-7 w-16 rounded bg-theme-subtle" />
        <div className="h-2.5 w-32 rounded bg-theme-subtle" />
      </div>
    ))}
  </div>
);
