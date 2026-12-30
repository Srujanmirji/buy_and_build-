import type { InputHTMLAttributes } from 'react';

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  onChange: (value: string) => void;
}

/** A labelled input. The hint and the error are both read out with the field. */
export function TextField({ id, label, hint, error, onChange, ...input }: TextFieldProps) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold text-slate-800">
        {label}
      </label>
      <input
        id={id}
        {...input}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 bg-white outline-none focus-visible:ring-4 focus-visible:ring-amber-400/30 ${
          error ? 'border-rose-500' : 'border-slate-300 focus-visible:border-amber-500'
        }`}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-[11px] text-slate-600 font-medium">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[11px] text-rose-700 font-bold">
          {error}
        </p>
      )}
    </div>
  );
}
