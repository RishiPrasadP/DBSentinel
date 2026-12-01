import React from 'react';

export interface ModalBackdropProps {
  onClick?: () => void;
  zIndexClass?: string;
}

/**
 * Isolated fixed backdrop layer that dims and blurs ONLY the underlying viewport.
 * Never wraps the dialog card, preventing backdrop-filter / opacity bleed into modal content.
 */
export const ModalBackdrop: React.FC<ModalBackdropProps> = ({
  onClick,
  zIndexClass = 'z-[90]',
}) => {
  return (
    <div
      aria-hidden="true"
      onClick={onClick}
      className={`fixed inset-0 ${zIndexClass} bg-slate-950/65 dark:bg-black/75 backdrop-blur-sm animate-fade-in`}
    />
  );
};
