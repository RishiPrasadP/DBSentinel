import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ModalBackdrop } from './ModalBackdrop';

// Track open modal count so stacked modals cleanly preserve scroll-lock until the last closes
let openModalCount = 0;

export interface ModalLayoutProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  ariaLabel?: string;
  stackLevel?: number;
}

/**
 * Accessible, Portal-mounted Modal Layout.
 * - Renders directly into document.body (avoids any parent transform/overflow/z-index stacking traps).
 * - Keeps backdrop layer and dialog card as separate sibling layers so backdrop blur/dimming NEVER darkens modal content.
 * - Locks body scroll while open and restores on unmount.
 * - Caps height to viewport (max-h-[90dvh]) with flex-col layout for scrollable body and fixed header/footer.
 */
export const ModalLayout: React.FC<ModalLayoutProps> = ({
  isOpen,
  onClose,
  children,
  maxWidthClass = 'max-w-3xl',
  closeOnBackdropClick = true,
  closeOnEscape = true,
  ariaLabel = 'Modal dialog',
  stackLevel = 0,
}) => {
  // Body scroll lock with nested stack safety
  useEffect(() => {
    if (!isOpen) return;

    openModalCount += 1;
    const prevOverflow = document.body.style.overflow;
    if (openModalCount === 1) {
      document.body.style.overflow = 'hidden';
    }

    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = prevOverflow || '';
      }
    };
  }, [isOpen]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen || !closeOnEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  if (!isOpen) return null;

  const backdropZ = stackLevel > 0 ? 'z-[110]' : 'z-[90]';
  const dialogZ = stackLevel > 0 ? 'z-[120]' : 'z-[100]';

  const modalNode = (
    <div className="relative" role="dialog" aria-modal="true" aria-label={ariaLabel}>
      {/* Separate Fixed Backdrop Layer */}
      <ModalBackdrop
        zIndexClass={backdropZ}
        onClick={closeOnBackdropClick ? onClose : undefined}
      />

      {/* Separate Dialog Positioning Layer */}
      <div
        className={`fixed inset-0 ${dialogZ} flex items-center justify-center p-3 sm:p-5 pointer-events-none overflow-y-auto`}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`pointer-events-auto modal-surface w-full ${maxWidthClass} rounded-2xl flex flex-col max-h-[92dvh] sm:max-h-[90dvh] overflow-hidden animate-modal-in text-theme-text`}
        >
          {children}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
};
