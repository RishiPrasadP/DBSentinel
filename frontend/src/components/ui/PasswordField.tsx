import React, { useState } from 'react';
import { FormField, FormFieldProps } from './FormField';

export type PasswordFieldProps = Omit<FormFieldProps, 'type' | 'rightElement'>;

export const PasswordField: React.FC<PasswordFieldProps> = ({
  leftIcon = 'lock',
  ...props
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <FormField
      {...props}
      leftIcon={leftIcon}
      type={visible ? 'text' : 'password'}
      rightElement={
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className="w-7 h-7 rounded-lg text-theme-muted hover:text-theme-text hover:bg-theme-subtle flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30"
        >
          <span className="material-symbols-outlined text-[17px]">
            {visible ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      }
    />
  );
};
