import React from 'react';
import { ModalLayout } from './ModalLayout';
import { ModalHeader } from './ModalHeader';
import { ModalFooter } from './ModalFooter';

export interface ConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  subtitle?: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isLoading?: boolean;
  stackLevel?: number;
}

export const ConfirmationDialog: React.FC<ConfirmationDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  subtitle = 'Confirmation Required',
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isLoading = false,
  stackLevel = 1,
}) => {
  const icon =
    variant === 'danger'
      ? 'warning'
      : variant === 'warning'
      ? 'error_outline'
      : 'help_outline';

  const iconColorClass =
    variant === 'danger'
      ? 'bg-rose-500/15 border-rose-500/30 text-rose-500'
      : variant === 'warning'
      ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
      : 'bg-blue-500/15 border-blue-500/30 text-blue-500';

  const confirmBtnClass =
    variant === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-500/20'
      : variant === 'warning'
      ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm shadow-amber-500/20'
      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-500/20';

  return (
    <ModalLayout
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-md"
      stackLevel={stackLevel}
      ariaLabel={title}
    >
      <ModalHeader
        title={title}
        subtitle={subtitle}
        icon={icon}
        iconColorClass={iconColorClass}
        onClose={onClose}
      />

      <div className="p-5 sm:p-6 text-xs sm:text-sm text-theme-muted leading-relaxed overflow-y-auto">
        {description}
      </div>

      <ModalFooter
        rightContent={
          <>
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 rounded-xl border border-theme-border bg-theme-subtle hover:bg-theme-hover text-xs font-semibold text-theme-text transition-colors disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 ${confirmBtnClass}`}
            >
              {isLoading && (
                <span className="material-symbols-outlined text-[16px] animate-spin">
                  refresh
                </span>
              )}
              <span>{confirmLabel}</span>
            </button>
          </>
        }
      />
    </ModalLayout>
  );
};
