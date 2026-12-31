import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AdInput, AdminAd, AdPlacement } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';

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

interface AdFormProps {
  /** The ad being edited, or undefined to create one. */
  ad?: AdminAd;
  /** `signal` stops the picture on its way up; the other details are saved by then. */
  onSubmit: (input: AdInput, image: File | null, signal: AbortSignal) => Promise<void>;
  onCancel: () => void;
}

/**
 * Create and edit share this form. An image is required to create: an ad
 * without one is saved but never shown, which is a trap better not set.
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
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const sending = useRef<AbortController | null>(null);
  /** Where focus goes once saving stops: the button that had it is off or gone. */
  const focusAfter = useRef('');
  useEffect(() => {
    if (isSaving || focusAfter.current === '') return;
    document.getElementById(focusAfter.current)?.focus();
    focusAfter.current = '';
  }, [isSaving]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!targetUrl.trim().startsWith('https://')) {
      setError('The link must start with https://.');
      return;
    }
    if (new Date(endsAt) <= new Date(startsAt)) {
      setError('The end must be after the start.');
      return;
    }
    if (!ad && image === null) {
      setError('Choose an image. An ad without one is never shown.');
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
      setError(cause instanceof Error ? cause.message : 'Could not save the ad.');
      focusAfter.current = ERROR_ID;
    } finally {
      setIsSaving(false);
    }
  }

  const field = 'mt-1 block w-full rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface';
  const label = 'block text-xs font-bold text-on-surface-variant';

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="ad-form-title"
      className="space-y-4 rounded-2xl border border-on-surface bg-surface-variant p-4"
      noValidate
    >
      <h3 id="ad-form-title" className="text-sm font-bold text-on-surface">
        {ad ? `Edit “${ad.headline}”` : 'New ad'}
      </h3>

      {/* Off while saving: what is typed then would not be in what was sent. */}
      <fieldset disabled={isSaving} className="grid min-w-0 gap-4 md:grid-cols-2">
        <label className={label}>
          Placement
          <select value={placement} onChange={(e) => setPlacement(e.target.value as AdPlacement)} className={field}>
            {Object.entries(PLACEMENT_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Advertiser
          <input required maxLength={80} value={advertiserName} onChange={(e) => setAdvertiserName(e.target.value)} className={field} />
        </label>
        <label className={label}>
          Headline
          <input required maxLength={90} value={headline} onChange={(e) => setHeadline(e.target.value)} className={field} />
        </label>
        <label className={label}>
          Button text
          <input required maxLength={24} value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} className={field} />
        </label>
        <label className={label}>
          Link (https only)
          <input required type="url" maxLength={2048} value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} className={field} />
        </label>
        <label className={label}>
          City (leave empty for every city)
          <input maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} className={field} />
        </label>
        <label className={label}>
          Starts
          <input required type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={field} />
        </label>
        <label className={label}>
          Ends
          <input required type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={field} />
        </label>
        <label className={`${label} md:col-span-2`}>
          {ad ? 'Replace image (optional)' : 'Image'} — 16:9, at least 1200px wide; JPEG, PNG or WebP
          <input
            type="file"
            accept={IMAGE_TYPES}
            required={!ad}
            onChange={(e) => setImage(e.target.files?.[0] ?? null)}
            className={field}
          />
        </label>
      </fieldset>

      {isSaving && image !== null && (
        <div className="flex flex-wrap items-center gap-3">
          <p id={AD_PROGRESS_ID} role="status" className="text-sm font-bold text-on-surface-variant">
            Uploading the picture…
          </p>
          <Button variant="outline" onClick={() => sending.current?.abort()}>
            Cancel upload
          </Button>
        </div>
      )}
      {error !== '' && (
        <p id={ERROR_ID} tabIndex={-1} role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex gap-3">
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
