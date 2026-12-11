import { useState, type FormEvent } from 'react';
import type { ServiceOffering, UpdateServiceOffering } from '@buybuild/contracts/types';
import { CONTACT_DETAILS_MESSAGE, hasContactDetails } from '@buybuild/contracts/contact-details';
import { Button } from '@buybuild/ui/Button';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import { fieldClass } from '../services.api';

type Field = 'title' | 'price' | 'unit' | 'pincodes' | 'inclusions';
type Draft = Record<Field, string>;

const FIELDS: { key: Field; label: string; multiline?: boolean; inputMode?: 'decimal' }[] = [
  { key: 'title', label: 'Package title' },
  { key: 'price', label: 'Price per unit (₹)', inputMode: 'decimal' },
  { key: 'unit', label: 'Unit (visit, room, appliance…)' },
  { key: 'pincodes', label: 'Serviceable pincodes (comma separated)' },
  { key: 'inclusions', label: 'Inclusions, exclusions and material terms', multiline: true },
];
/** The same limits the API sets on a package (SaveServiceOffering). */
const MIN_LENGTH: Partial<Record<Field, number>> = { title: 3, unit: 1, inclusions: 5 };
const MAX_PINCODES = 100;
const MAX_PRICE_PAISE = 2_000_000_000;

const pincodeList = (text: string) => text.split(/[\s,]+/).filter(Boolean);
const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

type Terms = Pick<ServiceOffering, 'title' | 'pricePaise' | 'unit' | 'inclusions' | 'pincodes'>;

/** The fields changed since `offering`, or what's wrong with each field. */
function check(draft: Draft, offering: Terms) {
  const errors: Partial<Record<Field, string>> = {};
  const changes: UpdateServiceOffering = {};
  for (const key of ['title', 'unit', 'inclusions'] as const) {
    const value = draft[key].trim();
    if (value.length < MIN_LENGTH[key]!)
      errors[key] =
        `Enter at least ${MIN_LENGTH[key]} character${MIN_LENGTH[key] === 1 ? '' : 's'}.`;
    else if (hasContactDetails(value)) errors[key] = CONTACT_DETAILS_MESSAGE;
    else if (value !== offering[key]) changes[key] = value;
  }
  const pricePaise = parseRupeesToPaise(draft.price);
  if (pricePaise === null) errors.price = 'Enter a price above ₹0, to the paisa.';
  else if (pricePaise > MAX_PRICE_PAISE) errors.price = 'Enter a price up to ₹2,00,00,000.';
  else if (pricePaise !== offering.pricePaise) changes.pricePaise = pricePaise;
  const pincodes = pincodeList(draft.pincodes);
  if (
    !pincodes.length ||
    pincodes.length > MAX_PINCODES ||
    pincodes.some((pincode) => !/^[1-9][0-9]{5}$/.test(pincode))
  )
    errors.pincodes = 'Enter 6-digit pincodes, separated by commas.';
  else if (!sameList(pincodes, offering.pincodes)) changes.pincodes = pincodes;
  return { errors, changes };
}

interface OfferingEditorProps {
  offering: ServiceOffering;
  /** Saves the changed fields; rejects with the server's message. */
  save: (changes: UpdateServiceOffering) => Promise<void>;
}

/**
 * Edits a package in place, so its link survives a price change. Only what
 * changed is sent. Jobs already booked keep the terms they were booked at.
 */
export function OfferingEditor({ offering, save }: OfferingEditorProps) {
  const original: Draft = {
    title: offering.title,
    price: (offering.pricePaise / 100).toFixed(2),
    unit: offering.unit,
    pincodes: offering.pincodes.join(', '),
    inclusions: offering.inclusions,
  };
  const [draft, setDraft] = useState(original);
  // What the draft started from: a field the owner didn't touch is never sent,
  // even if the package changed underneath (a reload, another tab).
  const [base, setBase] = useState<Terms>(offering);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState('');
  const [saved, setSaved] = useState(false);
  const id = (key: Field) => `offering-${offering.id}-${key}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { errors: found, changes } = check(draft, base);
    setErrors(found);
    setFormError('');
    setSaved(false);
    const first = FIELDS.find(({ key }) => found[key]);
    if (first) {
      document.getElementById(id(first.key))?.focus();
      return;
    }
    if (!Object.keys(changes).length) {
      setFormError('Nothing has changed yet.');
      return;
    }
    setSaving(true);
    try {
      await save(changes);
      setBase((current) => ({ ...current, ...changes }));
      setSaved(true);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not save the package.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <details className="rounded-xl border border-slate-200 p-4">
      <summary className="font-bold cursor-pointer min-h-[44px] flex items-center">
        Edit package
      </summary>
      <form className="grid md:grid-cols-2 gap-4 mt-3" noValidate onSubmit={(e) => void submit(e)}>
        {FIELDS.map(({ key, label, multiline, inputMode }) => {
          const props = {
            id: id(key),
            className: fieldClass,
            value: draft[key],
            'aria-invalid': Boolean(errors[key]),
            'aria-describedby': errors[key] ? `${id(key)}-error` : undefined,
            onChange: (e: { target: { value: string } }) => {
              setSaved(false);
              setDraft((current) => ({ ...current, [key]: e.target.value }));
            },
          };
          return (
            <div key={key} className={multiline ? 'md:col-span-2' : undefined}>
              <label htmlFor={id(key)} className="text-sm font-bold">
                {label}
              </label>
              {multiline ? (
                <textarea {...props} maxLength={2000} rows={3} />
              ) : (
                <input
                  {...props}
                  inputMode={inputMode}
                  maxLength={key === 'title' ? 100 : key === 'unit' ? 40 : undefined}
                />
              )}
              {errors[key] ? (
                <p id={`${id(key)}-error`} className="text-sm font-bold text-error mt-1">
                  {errors[key]}
                </p>
              ) : null}
            </div>
          );
        })}
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
          {formError ? (
            <p role="alert" className="text-sm font-bold text-error">
              {formError}
            </p>
          ) : null}
          {saved ? (
            <p role="status" className="text-sm font-bold">
              Saved. New bookings use these terms.
            </p>
          ) : null}
        </div>
      </form>
    </details>
  );
}
