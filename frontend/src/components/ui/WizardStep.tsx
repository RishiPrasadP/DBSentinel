import React from 'react';

export interface WizardStepProps {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}

export const WizardStep: React.FC<WizardStepProps> = ({
  title,
  description,
  badge,
  children,
}) => {
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-1">
        <div>
          <h3 className="text-sm sm:text-[15px] font-bold text-theme-text leading-snug">
            {title}
          </h3>
          {description && (
            <p className="text-theme-muted text-xs mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {badge}
      </div>
      {children}
    </div>
  );
};
