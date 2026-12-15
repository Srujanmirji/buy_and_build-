import { MarketplaceIcon, type MarketplaceIconName } from '../../../../shared/components/MarketplaceIcon';
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

/**
 * The two controls the post-property form is built from.
 *
 * Choices are real radio buttons, styled as chips: a keyboard user moves
 * between them with the arrow keys, and a screen reader hears "2 of 6".
 */
interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Shown inside the field, before the text: "₹", "+91". */
  prefix?: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
}

export function TextField({ id, label, value, onChange, prefix, hint, error, optional, ...input }: TextFieldProps) {
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');

  return (
    <div className="property-post-field">
      <label htmlFor={id}>
        {label}
        {optional ? <span className="property-post-optional"> (optional)</span> : null}
      </label>
      <div className="property-post-input" data-invalid={Boolean(error)}>
        {prefix ? <span aria-hidden="true">{prefix}</span> : null}
        <input
          {...input}
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
        />
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="property-post-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="property-post-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  optional?: boolean;
}

/** Longer text, with its message tied to it the way TextField's is. */
export function TextArea({ id, label, value, onChange, error, optional, ...textarea }: TextAreaProps) {
  return (
    <div className="property-post-field">
      <label htmlFor={id}>
        {label}
        {optional ? <span className="property-post-optional"> (optional)</span> : null}
      </label>
      <textarea
        {...textarea}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="property-post-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface ChoiceGroupProps<T extends string> {
  name: string;
  legend: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | '';
  onChange: (value: T) => void;
  error?: string;
  optional?: boolean;
  /** An icon per option draws the choices as cards instead of chips. Looks only. */
  icons?: Partial<Record<T, MarketplaceIconName>>;
}

export function ChoiceGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  error,
  optional,
  icons,
}: ChoiceGroupProps<T>) {
  return (
    <fieldset
      className="property-post-choices"
      data-look={icons ? 'cards' : 'chips'}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${name}-error` : undefined}
    >
      <legend>
        {legend}
        {optional ? <span className="property-post-optional"> (optional)</span> : null}
      </legend>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>
              {icons?.[option.value] ? (
                <MarketplaceIcon name={icons[option.value]!} className="property-post-choice-icon" />
              ) : null}
              {option.label}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${name}-error`} className="property-post-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

interface CheckGroupProps<T extends string> {
  name: string;
  legend: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  values: readonly T[];
  onChange: (values: T[]) => void;
  hint?: string;
  /** A group the form cannot do without: no "(optional)", and it can carry an error. */
  isRequired?: boolean;
  error?: string;
}

/** Choose several: the same chips as a ChoiceGroup, as checkboxes. Always optional. */
export function CheckGroup<T extends string>({
  name,
  legend,
  options,
  values,
  onChange,
  hint,
  isRequired,
  error,
}: CheckGroupProps<T>) {
  const described = [hint ? `${name}-hint` : null, error ? `${name}-error` : null].filter(Boolean).join(' ');
  return (
    <fieldset
      className="property-post-choices"
      aria-invalid={error ? true : undefined}
      aria-describedby={described || undefined}
    >
      <legend>
        {legend}
        {isRequired ? null : <span className="property-post-optional"> (optional)</span>}
      </legend>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="checkbox"
              name={name}
              value={option.value}
              checked={values.includes(option.value)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...values, option.value]
                    : values.filter((value) => value !== option.value),
                )
              }
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {hint ? (
        <p id={`${name}-hint`} className="property-post-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${name}-error`} className="property-post-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
