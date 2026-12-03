import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  badge,
  actions,
}) => {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 mb-6">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="font-headline-lg text-[22px] lg:text-[24px] text-primary font-bold tracking-tight">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="font-body-sm text-[13px] text-on-surface-variant mt-1">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5">
          {actions}
        </div>
      )}
    </div>
  );
};
