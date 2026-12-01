import React from 'react';

export interface FormFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  leftIcon?: string;
  rightElement?: React.ReactNode;
  mono?: boolean;
  containerClassName?: string;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  required,
  error,
  helperText,
  leftIcon,
  rightElement,
  mono = false,
  id,
  className = '',
  containerClassName = '',
  disabled,
  ...props
}) => {
  const inputId = id || `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <div className={`space-y-1.5 ${containerClassName}`}>
      <label
        htmlFor={inputId}
        className="flex items-center gap-1 text-xs font-semibold text-theme-text select-none"
      >
        <span>{label}</span>
        {required && (
          <span className="text-rose-500 font-bold" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div className="relative flex items-center">
        {leftIcon && (
          <span
            aria-hidden="true"
            className="material-symbols-outlined absolute left-3 text-[17px] text-theme-muted pointer-events-none"
          >
            {leftIcon}
          </span>
        )}

        <input
          id={inputId}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined
          }
          className={`w-full h-10 rounded-xl bg-theme-input-bg border text-xs text-theme-text placeholder:text-theme-muted/75 transition-all focus:outline-none focus:ring-2 ${
            leftIcon ? 'pl-9' : 'pl-3.5'
          } ${rightElement ? 'pr-10' : 'pr-3.5'} ${
            mono ? 'font-mono' : 'font-sans'
          } ${
            error
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-theme-input-border hover:border-theme-muted/60 focus:border-blue-500 focus:ring-blue-500/20'
          } ${
            disabled
              ? 'opacity-55 cursor-not-allowed bg-theme-subtle'
              : ''
          } ${className}`}
          {...props}
        />

        {rightElement && (
          <div className="absolute right-2.5 flex items-center">{rightElement}</div>
        )}
      </div>

      {error ? (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="text-[11px] font-medium text-rose-500 flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[13px]">error</span>
          <span>{error}</span>
        </p>
      ) : (
        helperText && (
          <p id={`${inputId}-help`} className="text-[11px] text-theme-muted leading-snug">
            {helperText}
          </p>
        )
      )}
    </div>
  );
};
