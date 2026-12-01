import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

export interface FormSelectProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  helperText?: string;
  id?: string;
  ariaLabel?: string;
  compact?: boolean;
  containerClassName?: string;
}

/**
 * Accessible custom dropdown rendered via React Portal into document.body.
 * Guarantees dropdown menus are NEVER clipped by modal overflow-hidden containers,
 * adapts seamlessly to dark & light themes, and supports keyboard navigation.
 */
export const FormSelect: React.FC<FormSelectProps> = ({
  label,
  value,
  onChange,
  options,
  placeholder = 'Select an option...',
  required,
  disabled = false,
  error,
  helperText,
  id,
  ariaLabel,
  compact = false,
  containerClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(() =>
    Math.max(0, options.findIndex((o) => o.value === value))
  );
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, width: 200, openUpward: false });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectId =
    id || `select-${(label || ariaLabel || 'input').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  const selectedOption = options.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedMenuHeight = Math.min(260, options.length * 42 + 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedMenuHeight && rect.top > estimatedMenuHeight;

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: Math.max(rect.width, 180),
      openUpward,
    });
  }, [options.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const idx = options.findIndex((o) => o.value === value);
    setHighlightedIndex(idx >= 0 ? idx : 0);

    const handleScrollOrResize = () => updatePosition();
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, options, value, updatePosition]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!open) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (options[highlightedIndex]) {
          onChange(options[highlightedIndex].value);
          setOpen(false);
        }
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  return (
    <div className={`space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="flex items-center gap-1 text-xs font-semibold text-theme-text select-none"
        >
          <span>{label}</span>
          {required && (
            <span className="text-rose-500 font-bold" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full flex items-center justify-between gap-2 rounded-xl bg-theme-input-bg border text-left text-xs transition-all focus:outline-none focus:ring-2 ${
          compact ? 'h-9 px-3' : 'h-10 px-3.5'
        } ${
          error
            ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
            : open
            ? 'border-blue-500 ring-2 ring-blue-500/20'
            : 'border-theme-input-border hover:border-theme-muted/60 focus:border-blue-500 focus:ring-blue-500/20'
        } ${disabled ? 'opacity-55 cursor-not-allowed bg-theme-subtle' : 'cursor-pointer'}`}
      >
        <span
          className={`truncate ${
            selectedOption ? 'text-theme-text font-medium' : 'text-theme-muted'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span
          className={`material-symbols-outlined text-[18px] text-theme-muted flex-shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-blue-500' : ''
          }`}
        >
          expand_more
        </span>
      </button>

      {error ? (
        <p role="alert" className="text-[11px] font-medium text-rose-500 flex items-center gap-1">
          <span className="material-symbols-outlined text-[13px]">error</span>
          <span>{error}</span>
        </p>
      ) : (
        helperText && <p className="text-[11px] text-theme-muted leading-snug">{helperText}</p>
      )}

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-labelledby={selectId}
            style={{
              position: 'fixed',
              top: coords.openUpward ? undefined : coords.top,
              bottom: coords.openUpward ? window.innerHeight - coords.top : undefined,
              left: Math.min(coords.left, window.innerWidth - coords.width - 12),
              width: coords.width,
            }}
            className="z-[200] bg-theme-card border border-theme-border rounded-xl shadow-2xl py-1.5 max-h-64 overflow-y-auto custom-scrollbar animate-fade-in"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400 font-semibold'
                      : isHighlighted
                      ? 'bg-theme-subtle text-theme-text'
                      : 'text-theme-text hover:bg-theme-subtle'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate">{opt.label}</div>
                    {opt.description && (
                      <div className="text-[10px] text-theme-muted truncate mt-0.5">
                        {opt.description}
                      </div>
                    )}
                  </div>
                  {isSelected && (
                    <span className="material-symbols-outlined text-[16px] text-blue-500 flex-shrink-0">
                      check
                    </span>
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
};
