import React from 'react';

export interface DiagnosticStepItem {
  step: string;
  status: 'passed' | 'warning' | 'failed' | 'skipped';
  message: string;
  latency_ms?: number;
}

export interface DiagnosticResultProps {
  testing: boolean;
  completed: boolean;
  success: boolean;
  steps: DiagnosticStepItem[];
  emptyTitle?: string;
  emptyDescription?: string;
  summaryBanner?: string;
}

export const DiagnosticResult: React.FC<DiagnosticResultProps> = ({
  testing,
  completed,
  success,
  steps,
  emptyTitle = 'Diagnostics Not Run Yet',
  emptyDescription = 'Run connectivity diagnostics to validate network reachability, authentication, SSL/TLS, and monitoring permissions.',
  summaryBanner,
}) => {
  if (testing) {
    return (
      <div className="p-6 rounded-xl bg-theme-base border border-theme-border text-center space-y-3">
        <div className="w-10 h-10 rounded-full border-2 border-blue-500 border-t-transparent animate-spin mx-auto" />
        <div>
          <span className="text-xs font-bold text-theme-text block">
            Executing Live Connectivity &amp; Telemetry Probes...
          </span>
          <span className="text-[11px] text-theme-muted block mt-0.5">
            Verifying DNS, TCP port reachability, TLS handshake, and credentials
          </span>
        </div>
      </div>
    );
  }

  if (!completed) {
    return (
      <div className="text-center py-8 px-4 border border-dashed border-theme-border bg-theme-base rounded-xl space-y-2.5">
        <div className="w-11 h-11 rounded-full bg-blue-500/12 border border-blue-500/25 text-blue-500 flex items-center justify-center mx-auto">
          <span className="material-symbols-outlined text-[22px]">network_check</span>
        </div>
        <h4 className="text-xs font-bold text-theme-text">{emptyTitle}</h4>
        <p className="text-[11px] text-theme-muted max-w-md mx-auto leading-relaxed">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
          success
            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
            : 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-400'
        }`}
      >
        <span className="material-symbols-outlined text-[20px] flex-shrink-0">
          {success ? 'check_circle' : 'error'}
        </span>
        <span className="font-semibold">
          {summaryBanner ||
            (success
              ? 'All connectivity, TLS, authentication, and permission probes passed.'
              : 'One or more diagnostic checks failed. Review the trace below before activating.')}
        </span>
      </div>

      <div className="divide-y divide-theme-border border border-theme-border rounded-xl bg-theme-base overflow-hidden">
        {steps.map((r, i) => (
          <div
            key={`${r.step}-${i}`}
            className="p-3 flex items-start sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className={`material-symbols-outlined text-[18px] mt-0.5 flex-shrink-0 ${
                  r.status === 'passed'
                    ? 'text-emerald-500'
                    : r.status === 'warning'
                    ? 'text-amber-500'
                    : r.status === 'skipped'
                    ? 'text-theme-muted'
                    : 'text-rose-500'
                }`}
              >
                {r.status === 'passed'
                  ? 'check_circle'
                  : r.status === 'warning'
                  ? 'warning'
                  : r.status === 'skipped'
                  ? 'remove_circle_outline'
                  : 'cancel'}
              </span>
              <div className="min-w-0">
                <span className="font-bold text-theme-text block">{r.step}</span>
                <span className="text-[11px] text-theme-muted block leading-snug">
                  {r.message}
                </span>
              </div>
            </div>
            {typeof r.latency_ms === 'number' && (
              <span className="font-mono text-[11px] text-theme-muted tabular-nums flex-shrink-0">
                {r.latency_ms.toFixed(1)} ms
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
