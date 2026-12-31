import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import type { AdInput, AdminAd, AdPlacement } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { ApiError } from '../../../shared/api/problem';

export const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  property_detail_sidebar: 'Property page, beside the contact card',
  property_search_inline: 'Search results, after the sixth result',
  property_search_sidebar: 'Search results, below the filters (desktop)',
  properties_landing: 'Properties home, below "Browse by budget"',
};

const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';
const DAY_MS = 86_400_000;
const ERROR_ID = 'ad-form-error';
/** Said while a picture goes up, and the reason the list's Edit buttons are off. */
export const AD_PROGRESS_ID = 'ad-form-progress';

/** `2026-12-04T15:30` in the admin's own clock, as `<input type="datetime-local">` wants it. */
function localInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Each field with a message of its own, in the order they are on the form. */
type Field = 'advertiserName' | 'headline' | 'ctaLabel' | 'targetUrl' | 'startsAt' | 'endsAt' | 'image';
type FieldErrors = Partial<Record<Field, string>>;

const FIELD =
  'mt-1 block min-h-11 w-full rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface aria-[invalid=true]:border-rose-500';
const LABEL = 'block text-xs font-bold text-on-surface-variant';
const fieldId = (field: Field) => `ad-${field}`;

interface AdFormProps {
  /** The ad being edited, or undefined to create one. */
  ad?: AdminAd;
  /** `signal` stops the picture on its way up; the other details are saved by then. */
  onSubmit: (input: AdInput, image: File | null, signal: AbortSignal) => Promise<void>;
  onCancel: () => void;
}

/**
 * Create and edit share this form. An image is required to create: an ad
 * without one is saved but never shown, which is a trap better not set. So a
 * new ad saved without its picture still needs one here, while an ad opened
 * from the list without one can have its details changed.
 */
export function AdForm({ ad, onSubmit, onCancel }: AdFormProps) {
  const [placement, setPlacement] = useState<AdPlacement>(ad?.placement ?? 'property_detail_sidebar');
  const [advertiserName, setAdvertiserName] = useState(ad?.advertiserName ?? '');
  const [headline, setHeadline] = useState(ad?.headline ?? '');
  const [ctaLabel, setCtaLabel] = useState(ad?.ctaLabel ?? '');
  const [targetUrl, setTargetUrl] = useState(ad?.targetUrl ?? 'https://');
  const [city, setCity] = useState(ad?.city ?? '');
  const [startsAt, setStartsAt] = useState(localInput(ad?.startsAt ?? new Date().toISOString()));
  const [endsAt, setEndsAt] = useState(
    localInput(ad?.endsAt ?? new Date(Date.now() + 30 * DAY_MS).toISOString()),
  );
  const [isNew] = useState(!ad);
  const needsImage = isNew && !ad?.imageUrl;
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  /** Cancel was pressed, and the server is being asked whether it has the picture. */
  const [isChecking, setIsChecking] = useState(false);
  const sending = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The button that opened the form goes away or stays far below, so focus moves here.
  useEffect(() => headingRef.current?.focus(), []);
  /** Where focus goes once saving stops: the button that had it is off or gone. */
  const focusAfter = useRef('');
  useEffect(() => {
    if (isSaving || focusAfter.current === '') return;
    document.getElementById(focusAfter.current)?.focus();
    focusAfter.current = '';
  }, [isSaving]);

  /** What is wrong, top field first. */
  function problems(): FieldErrors {
    const found: FieldErrors = {};
    if (advertiserName.trim() === '') found.advertiserName = 'Enter the advertiser.';
    if (headline.trim() === '') found.headline = 'Enter a headline.';
    if (ctaLabel.trim() === '') found.ctaLabel = 'Enter the button text.';
    if (!targetUrl.trim().startsWith('https://')) found.targetUrl = 'The link must start with https://.';
    if (startsAt === '') found.startsAt = 'Choose when the ad starts.';
    if (endsAt === '') found.endsAt = 'Choose when the ad ends.';
    else if (new Date(endsAt) <= new Date(startsAt)) found.endsAt = 'The end must be after the start.';
    if (needsImage && image === null) found.image = 'Choose an image. An ad without one is never shown.';
    return found;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const found = problems();
    setFieldErrors(found);
    const [first] = Object.keys(found) as Field[];
    if (first) {
      document.getElementById(fieldId(first))?.focus();
      return;
    }

    const controller = new AbortController();
    sending.current = controller;
    setIsSaving(true);
    try {
      await onSubmit(
        {
          placement,
          advertiserName: advertiserName.trim(),
          headline: headline.trim(),
          ctaLabel: ctaLabel.trim(),
          targetUrl: targetUrl.trim(),
          city: city.trim() === '' ? null : city.trim(),
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
        },
        image,
        controller.signal,
      );
    } catch (cause: unknown) {
      // The server reads the link more closely than the check above.
      if (cause instanceof ApiError && cause.code === 'INVALID_TARGET_URL') {
        setFieldErrors({ targetUrl: cause.message });
        focusAfter.current = fieldId('targetUrl');
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not save the ad.');
        focusAfter.current = ERROR_ID;
      }
    } finally {
      setIsSaving(false);
      setIsChecking(false);
    }
  }

  /** The message goes when the field is changed. */
  const checked = (name: Field) => ({
    name,
    error: fieldErrors[name],
    onInput: () =>
      setFieldErrors((current) => ({
        ...current,
        [name]: undefined,
        // Dates in the wrong order are said at Ends, and moving Starts can be the correction.
        ...(name === 'startsAt' && endsAt !== '' && { endsAt: undefined }),
      })),
  });

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="ad-form-title"
      className="space-y-4 rounded-2xl border border-on-surface bg-surface-variant p-4"
      noValidate
    >
      <h3 id="ad-form-title" ref={headingRef} tabIndex={-1} className="text-sm font-bold text-on-surface">
        {ad ? `Edit “${ad.headline}”` : 'New ad'}
      </h3>

      {/* Off while saving: what is typed then would not be in what was sent. */}
      <fieldset disabled={isSaving} className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <label className={LABEL}>
          Placement
          <select value={placement} onChange={(e) => setPlacement(e.target.value as AdPlacement)} className={FIELD}>
            {Object.entries(PLACEMENT_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <AdField
          {...checked('advertiserName')}
          label="Advertiser"
          required
          maxLength={80}
          value={advertiserName}
          onChange={(e) => setAdvertiserName(e.target.value)}
        />
        <AdField
          {...checked('headline')}
          label="Headline"
          required
          maxLength={90}
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
        />
        <AdField
          {...checked('ctaLabel')}
          label="Button text"
          required
          maxLength={24}
          value={ctaLabel}
          onChange={(e) => setCtaLabel(e.target.value)}
        />
        <AdField
          {...checked('targetUrl')}
          label="Link (https only)"
          required
          type="url"
          maxLength={2048}
          value={targetUrl}
          onChange={(e) => setTargetUrl(e.target.value)}
        />
        <label className={LABEL}>
          City (leave empty for every city)
          <input maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} className={FIELD} />
        </label>
        <AdField
          {...checked('startsAt')}
          label="Starts"
          required
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
        />
        <AdField
          {...checked('endsAt')}
          label="Ends"
          required
          type="datetime-local"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
        />
        <AdField
          {...checked('image')}
          label={`${ad?.imageUrl ? 'Replace image (optional)' : needsImage ? 'Image' : 'Image (optional)'} — 16:9, at least 1200px wide; JPEG, PNG or WebP`}
          type="file"
          accept={IMAGE_TYPES}
          required={needsImage}
          onChange={(e) => setImage(e.target.files?.[0] ?? null)}
          wrapperClassName="md:col-span-2"
        />
      </fieldset>

      {isSaving && image !== null && (
        <div className="flex flex-wrap items-center gap-3">
          <p id={AD_PROGRESS_ID} role="status" className="text-sm font-bold text-on-surface-variant">
            {isChecking ? 'Checking whether it was sent…' : 'Uploading the picture…'}
          </p>
          {!isChecking && (
            <Button
              variant="outline"
              onClick={() => {
                sending.current?.abort();
                setIsChecking(true);
              }}
            >
              Cancel upload
            </Button>
          )}
        </div>
      )}
      {error !== '' && (
        <p id={ERROR_ID} tabIndex={-1} role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={isSaving}
          className="min-h-11 rounded-xl bg-brand-ink px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : ad ? 'Save changes' : 'Create ad'}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={onCancel}
          className="min-h-11 rounded-xl border border-outline-variant px-4 py-2 text-sm font-bold text-on-surface disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

interface AdFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  name: Field;
  label: string;
  error?: string;
  wrapperClassName?: string;
}

/** A labelled input. Its message is outside the label, so it is read as a description, not as the name. */
function AdField({ name, label, error, wrapperClassName, ...input }: AdFieldProps) {
  const id = fieldId(name);
  return (
    <div className={wrapperClassName}>
      <label className={LABEL}>
        {label}
        <input
          {...input}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={FIELD}
        />
      </label>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-bold text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
