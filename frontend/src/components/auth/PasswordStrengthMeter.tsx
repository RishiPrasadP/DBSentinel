import React from 'react';

interface PasswordStrengthMeterProps {
  password: string;
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({ password }) => {
  const hasMinLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  const criteria = [hasMinLength, hasUpper, hasLower, hasNumber, hasSpecial];
  const passedCount = criteria.filter(Boolean).length;

  let strengthLabel = 'Too Weak';
  let barColor = 'bg-rose-500';
  let percentage = 10;

  if (!password) {
    strengthLabel = 'Enter Password';
    barColor = 'bg-theme-border';
    percentage = 0;
  } else if (passedCount <= 2) {
    strengthLabel = 'Weak';
    barColor = 'bg-rose-500';
    percentage = 30;
  } else if (passedCount === 3) {
    strengthLabel = 'Moderate';
    barColor = 'bg-amber-500';
    percentage = 60;
  } else if (passedCount === 4) {
    strengthLabel = 'Strong';
    barColor = 'bg-emerald-500';
    percentage = 85;
  } else {
    strengthLabel = 'Enterprise-Grade';
    barColor = 'bg-gradient-to-r from-blue-500 to-indigo-500';
    percentage = 100;
  }

  return (
    <div className="space-y-2 mt-2">
      {/* Progress bar + label */}
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className="text-theme-muted">Password Strength:</span>
        <span
          className={
            passedCount <= 2
              ? 'text-rose-500'
              : passedCount === 3
              ? 'text-amber-500'
              : passedCount === 4
              ? 'text-emerald-500'
              : 'text-blue-500 font-bold'
          }
        >
          {strengthLabel}
        </span>
      </div>

      <div className="w-full h-1.5 bg-theme-base/80 rounded-full overflow-hidden border border-theme-border/50">
        <div
          className={`h-full transition-all duration-300 rounded-full ${barColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Requirement chips */}
      <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
        <div className={`flex items-center gap-1 ${hasMinLength ? 'text-emerald-500' : 'text-theme-muted'}`}>
          <span className="material-symbols-outlined text-[13px]">
            {hasMinLength ? 'check_circle' : 'radio_button_unchecked'}
          </span>
          <span>8+ Characters</span>
        </div>

        <div className={`flex items-center gap-1 ${hasUpper ? 'text-emerald-500' : 'text-theme-muted'}`}>
          <span className="material-symbols-outlined text-[13px]">
            {hasUpper ? 'check_circle' : 'radio_button_unchecked'}
          </span>
          <span>Uppercase letter</span>
        </div>

        <div className={`flex items-center gap-1 ${hasNumber ? 'text-emerald-500' : 'text-theme-muted'}`}>
          <span className="material-symbols-outlined text-[13px]">
            {hasNumber ? 'check_circle' : 'radio_button_unchecked'}
          </span>
          <span>At least 1 number</span>
        </div>

        <div className={`flex items-center gap-1 ${hasSpecial ? 'text-emerald-500' : 'text-theme-muted'}`}>
          <span className="material-symbols-outlined text-[13px]">
            {hasSpecial ? 'check_circle' : 'radio_button_unchecked'}
          </span>
          <span>Special character (!@#)</span>
        </div>
      </div>
    </div>
  );
};
