import type { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export function Input({
  label,
  error,
  helperText,
  id,
  className = '',
  disabled,
  type = 'text',
  ...props
}: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  const baseInputStyles =
    'w-full min-h-[44px] h-12 px-3 border rounded-xl bg-surface-container-lowest text-on-surface text-base transition-colors focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed';

  const stateStyles = error
    ? 'border-2 border-error bg-error-container text-on-error-container focus:border-error focus:ring-1 focus:ring-error'
    : 'border-outline-variant focus:border-primary-container focus:ring-1 focus:ring-primary-container';

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className={`block text-xs font-semibold mb-1 ${
            error ? 'text-error' : 'text-on-surface-variant'
          }`}
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        type={type}
        disabled={disabled}
        className={`${baseInputStyles} ${stateStyles} ${className}`}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
        {...props}
      />
      {error && (
        <p id={`${inputId}-error`} className="text-xs text-error mt-1 font-medium">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={`${inputId}-helper`} className="text-xs text-on-surface-variant mt-1">
          {helperText}
        </p>
      )}
    </div>
  );
}
