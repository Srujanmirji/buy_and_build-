import { useState, type FormEvent } from 'react';
import type { OwnProvider, UpdateProviderRequest } from '@buybuild/contracts/types';
import { CONTACT_DETAILS_MESSAGE, hasContactDetails } from '@buybuild/contracts/contact-details';
import { updateBusiness } from '../../../shared/api/businesses.api';

type TextField = 'businessName' | 'about' | 'locality' | 'city' | 'pincode';
type NumberField = 'experienceYears' | 'projectsCompleted';

const TEXT_FIELDS: { key: TextField; label: string; multiline?: boolean; hint?: string }[] = [
  { key: 'businessName', label: 'Business name' },
  { key: 'about', label: 'About', multiline: true },
  { key: 'locality', label: 'Locality' },
  { key: 'city', label: 'City' },
  { key: 'pincode', label: 'Pincode', hint: '6 digits' },
];
const NUMBER_FIELDS: { key: NumberField; label: string; max: number }[] = [
  { key: 'experienceYears', label: 'Years of experience', max: 80 },
  { key: 'projectsCompleted', label: 'Projects completed', max: 100000 },
];
/** Seen by every visitor, so a number here would skip contact access. */
const PUBLIC_TEXT: TextField[] = ['businessName', 'about', 'locality', 'city'];
/** The API can set these but not clear them, and a business may never have had one. */
const KEEP_ONCE_SET: Partial<Record<TextField, string>> = {
  locality: 'A locality can be changed but not removed.',
  pincode: 'A pincode can be changed but not removed.',
};
type Field = TextField | NumberField;
type Draft = Record<Field, string>;

/** What's wrong with each field, checked on the trimmed values the API will see. */
function problems(draft: Draft, original: Draft): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {};
  for (const { key } of TEXT_FIELDS) {
    const value = draft[key].trim();
    const keepMessage = KEEP_ONCE_SET[key];
    if (key === 'about') continue;
    if (!value && keepMessage) {
      if (original[key].trim()) found[key] = keepMessage;
    } else if (key === 'pincode') {
      if (!/^[1-9][0-9]{5}$/.test(value)) found[key] = 'Enter a 6-digit pincode.';
    } else if (value.length < 2) found[key] = 'Enter at least 2 characters.';
  }
  for (const key of PUBLIC_TEXT)
    if (!found[key] && hasContactDetails(draft[key])) found[key] = CONTACT_DETAILS_MESSAGE;
  for (const { key, max } of NUMBER_FIELDS) {
    const value = Number(draft[key]);
    if (draft[key].trim() === '' || !Number.isInteger(value) || value < 0 || value > max)
      found[key] = `Enter a whole number from 0 to ${max}.`;
  }
  return found;
}

interface BusinessEditFormProps {
  business: OwnProvider;
  onSaved: (next: OwnProvider) => void;
  onCancel: () => void;
}

/**
 * Edits a business's details. Only what changed is sent; the trade can't be
 * changed here. Saving keeps the business where it stands, and our team
 * reviews the edit afterwards.
 */
export function BusinessEditForm({ business, onSaved, onCancel }: BusinessEditFormProps) {
  const original: Draft = {
    businessName: business.businessName,
    about: business.about ?? '',
    locality: business.locality ?? '',
    city: business.city,
    pincode: business.pincode ?? '',
    experienceYears: String(business.experienceYears),
    projectsCompleted: String(business.projectsCompleted),
  };
  const [draft, setDraft] = useState(original);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = problems(draft, original);
    setErrors(found);
    setFormError('');
    // In form order, so focus lands on the first thing to fix and its message is read out.
    const first = [...TEXT_FIELDS, ...NUMBER_FIELDS].find(({ key }) => found[key]);
    if (first) {
      document.getElementById(`biz-edit-${first.key}`)?.focus();
      return;
    }

    const changes: UpdateProviderRequest = {};
    for (const { key } of TEXT_FIELDS) {
      const value = draft[key].trim();
      if (value !== original[key].trim()) changes[key] = value;
    }
    for (const { key } of NUMBER_FIELDS)
      if (draft[key] !== original[key]) changes[key] = Number(draft[key]);
    if (!Object.keys(changes).length) {
      setFormError('Nothing has changed yet.');
      return;
    }

    setBusy(true);
    try {
      onSaved(await updateBusiness(business.listingCode, changes));
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Could not save your changes.');
    } finally {
      setBusy(false);
    }
  };

  const set = (key: Field, value: string) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <form
      className="biz-card biz-edit"
      aria-labelledby="edit-heading"
      // Checked in submit, on the trimmed values, so every problem shows on its field.
      noValidate
      onSubmit={(e) => void submit(e)}
    >
      <h3 id="edit-heading">Edit details</h3>
      <p className="biz-edit-note">
        Your business stays as it is while our team reviews the changes. The trade can’t be changed;
        list a new business for another trade.
      </p>
      <div className="biz-edit-grid">
        {TEXT_FIELDS.map(({ key, label, multiline, hint }) => {
          const id = `biz-edit-${key}`;
          const describedBy = errors[key] ? `${id}-error` : undefined;
          return (
            <div key={key} className={multiline ? 'biz-field biz-field-wide' : 'biz-field'}>
              <label htmlFor={id}>
                {label}
                {hint ? <span className="biz-field-hint"> ({hint})</span> : null}
              </label>
              {multiline ? (
                <textarea
                  id={id}
                  value={draft[key]}
                  maxLength={2000}
                  rows={4}
                  aria-invalid={Boolean(errors[key])}
                  aria-describedby={describedBy}
                  onChange={(e) => set(key, e.target.value)}
                />
              ) : (
                <input
                  id={id}
                  value={draft[key]}
                  maxLength={key === 'businessName' ? 120 : key === 'pincode' ? 6 : 80}
                  inputMode={key === 'pincode' ? 'numeric' : undefined}
                  aria-invalid={Boolean(errors[key])}
                  aria-describedby={describedBy}
                  onChange={(e) => set(key, e.target.value)}
                />
              )}
              {errors[key] ? (
                <p id={`${id}-error`} className="biz-field-error">
                  {errors[key]}
                </p>
              ) : null}
            </div>
          );
        })}
        {NUMBER_FIELDS.map(({ key, label, max }) => (
          <div key={key} className="biz-field">
            <label htmlFor={`biz-edit-${key}`}>{label}</label>
            <input
              id={`biz-edit-${key}`}
              type="number"
              min={0}
              max={max}
              step={1}
              required
              value={draft[key]}
              aria-invalid={Boolean(errors[key])}
              aria-describedby={errors[key] ? `biz-edit-${key}-error` : undefined}
              onChange={(e) => set(key, e.target.value)}
            />
            {errors[key] ? (
              <p id={`biz-edit-${key}-error`} className="biz-field-error">
                {errors[key]}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      {formError ? (
        <p role="alert" className="biz-field-error">
          {formError}
        </p>
      ) : null}
      <div className="biz-actions">
        <button type="submit" className="svc-btn svc-btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
        <button
          type="button"
          className="svc-btn svc-btn-outline"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
