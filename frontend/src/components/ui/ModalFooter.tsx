import React from 'react';

export interface ModalFooterProps {
  leftContent?: React.ReactNode;
  rightContent?: React.ReactNode;
  children?: React.ReactNode;
}

export const ModalFooter: React.FC<ModalFooterProps> = ({
  leftContent,
  rightContent,
  children,
}) => {
  if (children) {
    return (
      <div className="px-4 sm:px-6 py-3.5 border-t border-theme-border bg-theme-sidebar flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
        {children}
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 py-3.5 border-t border-theme-border bg-theme-sidebar flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
      <div className="flex items-center gap-2">{leftContent}</div>
      <div className="flex flex-wrap items-center gap-2 ml-auto">{rightContent}</div>
    </div>
  );
};
