import React from 'react';

export interface WizardStepMeta {
  num: number;
  label: string;
  icon?: string;
}

export interface WizardProgressProps {
  steps: WizardStepMeta[];
  currentStep: number;
  onStepClick?: (stepNum: number) => void;
}

/**
 * Responsive, wrap-safe progress stepper bar.
 * Completed steps can be clicked to jump back when onStepClick is provided.
 */
export const WizardProgress: React.FC<WizardProgressProps> = ({
  steps,
  currentStep,
  onStepClick,
}) => {
  return (
    <div className="px-4 sm:px-6 py-3 bg-theme-base border-b border-theme-border flex-shrink-0">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {steps.map((s, idx) => {
          const isCurrent = currentStep === s.num;
          const isCompleted = currentStep > s.num;
          const canClick = Boolean(onStepClick && isCompleted);

          return (
            <React.Fragment key={s.num}>
              <button
                type="button"
                disabled={!canClick && !isCurrent}
                onClick={() => canClick && onStepClick?.(s.num)}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all flex-shrink-0 ${
                  isCurrent
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25 font-bold ring-2 ring-blue-500/30'
                    : isCompleted
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 cursor-pointer'
                    : 'bg-theme-card text-theme-muted border border-theme-border cursor-default'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    isCurrent
                      ? 'bg-white/20 text-white'
                      : isCompleted
                      ? 'bg-emerald-500 text-white'
                      : 'bg-theme-subtle text-theme-muted'
                  }`}
                >
                  {isCompleted ? '✓' : s.num}
                </span>
                <span className="whitespace-nowrap">{s.label}</span>
              </button>

              {idx < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`hidden md:block flex-1 min-w-[10px] h-[2px] rounded-full ${
                    currentStep > s.num ? 'bg-emerald-500/50' : 'bg-theme-border'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
