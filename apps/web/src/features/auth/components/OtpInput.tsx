import { useEffect, useRef } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (next: string) => void;
  /** Fired once the last digit lands, so the user never hunts for a button. */
  onComplete?: (code: string) => void;
  length?: number;
  disabled?: boolean;
  hasError?: boolean;
}

/**
 * Six separate boxes rather than one text field.
 *
 * The reason is not decoration: a single field makes the user count characters
 * to know they are done, and on Android the soft keyboard often covers the
 * submit button. Discrete boxes show progress at a glance, and completing the
 * last one submits.
 *
 * Paste is handled explicitly — people paste the whole code out of the SMS far
 * more often than they type it, and per-box maxLength would otherwise keep only
 * the first digit.
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  hasError = false,
}: OtpInputProps) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    // Focus the first empty box when the step opens, so typing just works.
    if (!disabled) inputs.current[Math.min(value.length, length - 1)]?.focus();
    // Deliberately keyed on `disabled` alone: re-running this on every
    // keystroke would fight the caret the user is already moving.
  }, [disabled]);

  const commit = (next: string) => {
    onChange(next);
    if (next.length === length) onComplete?.(next);
  };

  const handleChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return;

    // Typing into a box overwrites that position; pasting fills forward.
    const chars = value.padEnd(length, ' ').split('');
    digits.split('').forEach((digit, offset) => {
      if (index + offset < length) chars[index + offset] = digit;
    });
    const next = chars.join('').trimEnd().slice(0, length);
    commit(next);

    const landed = Math.min(index + digits.length, length - 1);
    inputs.current[landed]?.focus();
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      // Backspace on an empty box steps back and clears — what people expect
      // when correcting a mistyped digit.
      const target = value[index] ? index : Math.max(index - 1, 0);
      const chars = value.split('');
      chars[target] = '';
      commit(chars.join('').replace(/\s/g, ''));
      inputs.current[target]?.focus();
    }
    if (event.key === 'ArrowLeft') inputs.current[Math.max(index - 1, 0)]?.focus();
    if (event.key === 'ArrowRight') inputs.current[Math.min(index + 1, length - 1)]?.focus();
  };

  return (
    <div
      className={`flex justify-between gap-2 ${hasError ? 'animate-shake' : ''}`}
      role="group"
      aria-label={`${length}-digit verification code`}
    >
      {Array.from({ length }, (_, index) => {
        const digit = value[index] ?? '';
        return (
          <input
            key={index}
            ref={(el) => {
              inputs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            // Only the first box carries this: Android/iOS fill the whole code
            // from the SMS into it, and the paste path above spreads it out.
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${index + 1}`}
            value={digit}
            disabled={disabled}
            onChange={(e) => handleChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onFocus={(e) => e.target.select()}
            className={`h-14 w-full min-w-0 rounded-xl border-2 text-center font-heading text-xl font-black
              text-on-surface transition-all duration-200 outline-none
              disabled:opacity-60 disabled:cursor-not-allowed
              ${
                hasError
                  ? 'border-error bg-error-container/40'
                  : digit
                    ? 'border-primary-container bg-tertiary-container/50 scale-[1.03]'
                    : 'border-outline-variant bg-surface-container-lowest'
              }
              focus:border-primary-container focus:ring-4 focus:ring-primary-container/25`}
          />
        );
      })}
    </div>
  );
}
