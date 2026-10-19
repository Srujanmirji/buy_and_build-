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
    'h-12 min-h-[44px] w-full rounded-xl border bg-surface-container-lowest px-3 text-base text-on-surface shadow-[0_1px_0_rgba(9,38,52,0.03)] transition-[border-color,box-shadow] placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

  const stateStyles = error
    ? 'border-2 border-error bg-error-container text-on-error-container focus:border-error focus:ring-1 focus:ring-error'
    : 'border-outline-variant focus:border-primary focus:ring-2 focus:ring-primary/15';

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
