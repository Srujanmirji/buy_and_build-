import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Listing, UpdateListingRequest } from '@buybuild/contracts/types';
import { normaliseYouTubeUrl } from '@buybuild/contracts/youtube';
import { listingTextProblem } from '@buybuild/contracts/contact-details';

type PropertyType = NonNullable<UpdateListingRequest['propertyType']>;
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { ListingDocuments } from './ListingDocuments';
import { ListingVideoManager } from './ListingVideoManager';
import { LocationPin, type MapPoint } from './LocationPin';
import { FurnishingItemsPicker } from './FurnishingItemsPicker';
import { renewalDue } from '../lib/listing-status';
import { ApiError } from '../api/problem';
import {
  fetchOwnListing,
  setListingAvailability,
  renewListing,
  setListingPaused,
  updateListing,
  deleteListing,
} from '../api/listings.api';

/**
 * What a poster can do to their own listing after posting it.
 *
 * Until now the answer was nothing: a wrong price or a misspelt locality could
 * only be fixed by posting the property again, and a sold flat stayed in search
 * until an admin took it down.
 *
 * The form covers the fields this page already knows. Bedrooms, areas and
 * amenities are editable through the API but are not loaded here — reading a
 * listing back in full is its own endpoint, and not one this page has.
 */
interface ListingEditorProps {
  listing: Listing;
  onChanged: (listing: Listing) => void;
  /** Called once the listing is deleted for good; offers Delete when given. */
  onDeleted?: () => void;
  /**
   * Lays out the actions beside "Edit details" in place of the default
   * buttons. The editor still owns what they do: saving, the delete
   * confirmation and the messages after.
   */
  actions?: (controls: EditorControls) => ReactNode;
  /** Shown above the actions, with the same controls: the renewal question. */
  prompt?: (controls: EditorControls) => ReactNode;
}

export interface EditorControls {
  /** "Mark as rented", "Mark as sold" or "Put back on the market"; absent when neither applies. */
  availability?: { label: string; change: () => void };
  /** "Pause" or "Resume"; absent when the listing is neither live nor paused by its owner. */
  pause?: { label: string; change: () => void };
  /** "Renew" once expired, "Keep it live" in the last week; absent otherwise. */
  renew?: { label: string; change: () => void };
  /** Asks for confirmation first; absent when the page offers no delete. */
  startDelete?: () => void;
  isBusy: boolean;
}

const PROPERTY_TYPES: readonly PropertyType[] = [
  'apartment',
  'villa',
  'plot',
  'commercial_office',
  'commercial_shop',
  'warehouse',
  'industrial',
  'agricultural',
];

/** Rupees in the field, integer paise on the wire. */
function toPaise(rupees: string): number | undefined {
  const value = Number(rupees);
  return rupees.trim() !== '' && Number.isFinite(value) && value >= 0
    ? Math.round(value * 100)
    : undefined;
}

/** Key order does not make two item lists different. */
function sortedEntries(items: Record<string, number>): Array<[string, number]> {
  return Object.entries(items).sort(([a], [b]) => a.localeCompare(b));
}

function toRupees(paise: number | null | undefined): string {
  return paise === null || paise === undefined ? '' : String(paise / 100);
}

export function ListingEditor({ listing, onChanged, onDeleted, actions, prompt }: ListingEditorProps) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; description?: string; videoUrl?: string }>({});
  /** The saved YouTube link ('' for none), read when editing opens; null until then. */
  const [savedVideoUrl, setSavedVideoUrl] = useState<string | null>(null);
  /** The saved description ('' for none), read with the link; null until then. */
  const [savedDescription, setSavedDescription] = useState<string | null>(null);
  const [isVideoUrlUnread, setIsVideoUrlUnread] = useState(false);
  const noticeRef = useRef<HTMLParagraphElement>(null);

  // Renewing or marking sold from the prompt removes the button that was
  // pressed; land the reader on what happened rather than the top of the page.
  useEffect(() => {
    if (notice && document.activeElement === document.body) noticeRef.current?.focus();
  }, [notice]);

  const isForSale = listing.purpose === 'sale';
  const isAvailable = listing.status !== 'unavailable';
  // Only live ↔ sold and live ↔ paused are the owner's to change; the API
  // refuses the rest, so nothing else is offered (a listing our team hid stays hidden).
  const canChangeAvailability = listing.status === 'published' || listing.status === 'unavailable';
  const canPause = listing.status === 'published' || listing.status === 'paused';
  // "Sold" and "rented" are the same state; which word applies comes from the
  // listing's purpose, not from a second column.
  const closedWord = isForSale ? 'sold' : 'rented';
  const renewal = renewalDue(listing);

  const [form, setForm] = useState({
    title: listing.title,
    propertyType: listing.propertyType as PropertyType,
    localityPublic: listing.localityPublic,
    city: listing.city,
    state: listing.state,
    pincode: listing.pincode ?? '',
    price: toRupees(isForSale ? listing.salePricePaise : listing.monthlyRentPaise),
    reraNumber: listing.reraNumber ?? '',
    videoUrl: '',
    description: '',
  });

  // The listing row carries no video link or description; the owner's own read does.
  useEffect(() => {
    if (!isEditing) return;
    let isCurrent = true;
    setIsVideoUrlUnread(false);
    fetchOwnListing(listing.id)
      .then((owned) => {
        if (!isCurrent) return;
        const saved = owned.listing.videoUrl ?? '';
        const description = owned.listing.description ?? '';
        setSavedVideoUrl(saved);
        setSavedDescription(description);
        setForm((current) => ({ ...current, videoUrl: saved, description }));
      })
      .catch(() => {
        if (isCurrent) setIsVideoUrlUnread(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [isEditing, listing.id]);
  // Asked of an under-construction sale only; older ones were listed before it was.
  const asksRera = isForSale && listing.possessionStatus === 'under_construction';
  const savedPoint: MapPoint | null =
    listing.latitude != null && listing.longitude != null
      ? { latitude: listing.latitude, longitude: listing.longitude }
      : null;
  const [point, setPoint] = useState<MapPoint | null>(savedPoint);
  // Items only belong to a furnished home; furnishing itself is set when posting.
  const isFurnished = listing.furnishing === 'semi_furnished' || listing.furnishing === 'fully_furnished';
  const savedItems = (listing.furnishingItems ?? {}) as Record<string, number>;
  const [items, setItems] = useState<Record<string, number>>(savedItems);

  const change = (field: keyof typeof form) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === 'title' || field === 'description' || field === 'videoUrl') setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  /** The link as it would be stored: '' for none, null when it is not a YouTube link. */
  const typedVideoUrl = form.videoUrl.trim() === '' ? '' : normaliseYouTubeUrl(form.videoUrl);

  /** Only what actually changed: an edit should not rewrite untouched fields. */
  function patchFrom(): UpdateListingRequest {
    const patch: UpdateListingRequest = {};
    if (form.title !== listing.title) patch.title = form.title.trim();
    if (form.propertyType !== listing.propertyType) {
      patch.propertyType = form.propertyType;
    }
    if (form.localityPublic !== listing.localityPublic) {
      patch.localityPublic = form.localityPublic.trim();
    }
    if (form.city !== listing.city) patch.city = form.city.trim();
    if (form.state !== listing.state) patch.state = form.state.trim();
    if (form.pincode !== (listing.pincode ?? '')) patch.pincode = form.pincode.trim();
    // Sent only once the saved link is known, and only when it changed; null removes it.
    if (savedVideoUrl !== null && typedVideoUrl !== null && typedVideoUrl !== savedVideoUrl) {
      patch.videoUrl = typedVideoUrl || null;
    }
    // Sent only once the saved one is known, and only when it changed; '' clears it, as the post form does.
    if (savedDescription !== null && form.description.trim() !== savedDescription) {
      patch.description = form.description.trim();
    }
    if (asksRera && form.reraNumber.trim() !== (listing.reraNumber ?? '')) {
      patch.reraNumber = form.reraNumber.trim();
    }
    if (isFurnished && JSON.stringify(sortedEntries(items)) !== JSON.stringify(sortedEntries(savedItems))) {
      patch.furnishingItems = items;
    }
    if (point?.latitude !== savedPoint?.latitude || point?.longitude !== savedPoint?.longitude) {
      // Both halves, or null for both to remove the pin.
      patch.latitude = point?.latitude ?? null;
      patch.longitude = point?.longitude ?? null;
    }

    const paise = toPaise(form.price);
    const current = isForSale ? listing.salePricePaise : listing.monthlyRentPaise;
    if (paise !== undefined && paise !== current) {
      if (isForSale) patch.salePricePaise = paise;
      else patch.monthlyRentPaise = paise;
    }

    return patch;
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const formElement = event.currentTarget;
    // A refused field takes focus, so the reader hears why rather than staying on Save.
    const focusInvalid = () =>
      requestAnimationFrame(() => formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    if (typedVideoUrl === null) {
      setFieldErrors({ videoUrl: 'Paste a YouTube link.' });
      focusInvalid();
      return;
    }
    // Only a changed description is checked: an old one must not block fixing a price.
    const descriptionProblem =
      savedDescription !== null && form.description.trim() !== savedDescription
        ? listingTextProblem('description', form.description)
        : null;
    if (descriptionProblem) {
      setFieldErrors({ description: descriptionProblem });
      focusInvalid();
      return;
    }
    const patch = patchFrom();

    if (Object.keys(patch).length === 0) {
      setIsEditing(false);
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      const saved = await updateListing(listing.id, patch);
      onChanged(saved);
      if (patch.videoUrl !== undefined) setSavedVideoUrl(patch.videoUrl ?? '');
      if (patch.description !== undefined) setSavedDescription(patch.description);
      setIsEditing(false);
      setNotice('Saved. Our team looks at edited listings again before they count as reviewed.');
    } catch (cause: unknown) {
      // A refused title or link is said on its field; anything else above the form.
      const code = cause instanceof ApiError ? cause.code : undefined;
      const message = cause instanceof Error ? cause.message : 'Could not save your changes.';
      const field =
        code === 'TITLE_HAS_CONTACT_DETAILS'
          ? 'title'
          : code === 'DESCRIPTION_HAS_CONTACT_DETAILS'
            ? 'description'
            : code === 'VIDEO_URL_INVALID'
              ? 'videoUrl'
              : null;
      if (field) {
        setFieldErrors({ [field]: message });
        focusInvalid();
      } else setError(message);
    } finally {
      setIsSaving(false);
    }
  }

  async function remove() {
    setIsSaving(true);
    setError('');
    try {
      await deleteListing(listing.id);
      onDeleted?.();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this listing.');
      setIsSaving(false);
    }
  }

  async function changePaused(isPaused: boolean) {
    setIsSaving(true);
    setError('');
    try {
      onChanged(await setListingPaused(listing.id, { isPaused }));
      setNotice(
        isPaused
          ? 'Paused. It is out of search and its page is hidden until you resume it.'
          : 'Resumed, and in search again.',
      );
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  async function renew() {
    setIsSaving(true);
    setError('');
    try {
      onChanged(await renewListing(listing.id));
      setNotice('Renewed. Live for another 60 days.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not renew this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  async function changeAvailability(next: boolean) {
    setIsSaving(true);
    setError('');
    try {
      const saved = await setListingAvailability(listing.id, { isAvailable: next });
      onChanged(saved);
      setNotice(
        next
          ? 'Back on the market, and in search again.'
          : `Marked ${closedWord}. It has left search; its page stays up and says so.`,
      );
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  const controls: EditorControls = {
    availability: canChangeAvailability
      ? {
          label: isAvailable ? `Mark as ${closedWord}` : 'Put back on the market',
          change: () => void changeAvailability(!isAvailable),
        }
      : undefined,
    pause: canPause
      ? {
          label: listing.status === 'paused' ? 'Resume' : 'Pause',
          change: () => void changePaused(listing.status !== 'paused'),
        }
      : undefined,
    renew: renewal
      ? { label: renewal === 'expired' ? 'Renew' : 'Keep it live', change: () => void renew() }
      : undefined,
    startDelete: onDeleted ? () => setIsConfirmingDelete(true) : undefined,
    isBusy: isSaving || isConfirmingDelete,
  };

  return (
    <div className="pt-3 mt-1 border-t border-slate-100 space-y-3">
      {!isEditing && prompt?.(controls)}
      {!isEditing && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={() => {
              setIsEditing(true);
              setNotice('');
            }}
          >
            Edit details
          </Button>
          {actions ? (
            actions(controls)
          ) : (
            <>
              {controls.renew && (
                <Button
                  variant="primary"
                  size="sm"
                  className="text-xs"
                  disabled={isSaving}
                  onClick={controls.renew.change}
                >
                  {controls.renew.label}
                </Button>
              )}
              {canChangeAvailability && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  disabled={isSaving}
                  onClick={() => void changeAvailability(!isAvailable)}
                >
                  {isAvailable ? `Mark as ${closedWord}` : 'Put back on the market'}
                </Button>
              )}
              {onDeleted && !isConfirmingDelete && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs text-rose-800 border-rose-300 hover:bg-rose-50"
                  disabled={isSaving}
                  onClick={() => setIsConfirmingDelete(true)}
                >
                  Delete
                </Button>
              )}
            </>
          )}
        </div>
      )}

      {isConfirmingDelete && (
        <div role="alertdialog" aria-labelledby={`delete-${listing.id}-title`} className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-2">
          <p id={`delete-${listing.id}-title`} className="text-sm font-bold text-rose-900">
            Delete “{listing.title}” permanently?
          </p>
          <p className="text-xs text-rose-900">
            Its details, photos, video and documents are deleted and cannot be recovered. Buyers who saved it lose it
            too. If it is only rented or sold, mark it instead.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              className="text-xs bg-rose-800 hover:bg-rose-900"
              disabled={isSaving}
              onClick={() => void remove()}
            >
              {isSaving ? 'Deleting…' : 'Delete permanently'}
            </Button>
            <Button variant="ghost" size="sm" className="text-xs" disabled={isSaving} onClick={() => setIsConfirmingDelete(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {notice && (
        <p ref={noticeRef} tabIndex={-1} role="status" className="text-xs font-bold text-emerald-900">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}

      {isEditing && <ListingDocuments listingId={listing.id} />}

      {isEditing && <ListingVideoManager listingId={listing.id} />}

      {isEditing && (
        <form className="space-y-3" onSubmit={(event) => void save(event)}>
          <Input
            label="Title"
            value={form.title}
            onChange={(event) => change('title')(event.target.value)}
            minLength={3}
            maxLength={200}
            required
            error={fieldErrors.title}
          />

          {savedDescription !== null && (
            <div className="w-full">
              <label
                htmlFor={`description-${listing.id}`}
                className="block text-sm font-semibold text-on-surface mb-1.5"
              >
                Description (optional)
              </label>
              <textarea
                id={`description-${listing.id}`}
                className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2 text-base text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                rows={4}
                maxLength={5000}
                value={form.description}
                onChange={(event) => change('description')(event.target.value)}
                aria-invalid={fieldErrors.description ? true : undefined}
                aria-describedby={fieldErrors.description ? `description-${listing.id}-error` : undefined}
              />
              {fieldErrors.description && (
                <p id={`description-${listing.id}-error`} className="mt-1 text-sm text-error">
                  {fieldErrors.description}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={isForSale ? 'Asking price (₹)' : 'Monthly rent (₹)'}
              type="number"
              min={0}
              step={1}
              value={form.price}
              onChange={(event) => change('price')(event.target.value)}
            />

            <div className="w-full">
              <label
                htmlFor={`property-type-${listing.id}`}
                className="block text-sm font-semibold text-on-surface mb-1.5"
              >
                Property type
              </label>
              <select
                id={`property-type-${listing.id}`}
                className="h-12 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-base text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                value={form.propertyType}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    propertyType: event.target.value as PropertyType,
                  }))
                }
              >
                {PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Locality"
              value={form.localityPublic}
              onChange={(event) => change('localityPublic')(event.target.value)}
              required
            />
            <Input
              label="City"
              value={form.city}
              onChange={(event) => change('city')(event.target.value)}
              required
            />
            <Input
              label="State"
              value={form.state}
              onChange={(event) => change('state')(event.target.value)}
              required
            />
            <Input
              label="Pincode"
              value={form.pincode}
              onChange={(event) => change('pincode')(event.target.value)}
              inputMode="numeric"
              pattern="[1-9][0-9]{5}"
              helperText="Six digits"
            />
            {savedVideoUrl !== null && (
              <Input
                label="YouTube link (optional)"
                inputMode="url"
                maxLength={2000}
                value={form.videoUrl}
                onChange={(event) => change('videoUrl')(event.target.value)}
                helperText="A walkthrough on YouTube. Paste the link from Share."
                error={fieldErrors.videoUrl}
              />
            )}
            {isVideoUrlUnread && (
              <p className="text-xs text-on-surface-variant">
                The YouTube link and description could not be loaded. Close and edit again to change them.
              </p>
            )}
            {asksRera && (
              <Input
                label="RERA registration number"
                value={form.reraNumber}
                onChange={(event) => change('reraNumber')(event.target.value)}
                maxLength={60}
                // Not on an older listing posted before the number was asked:
                // its owner must still be able to fix a title or a price.
                required={Boolean(listing.reraNumber)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                helperText="Required for an under-construction sale."
              />
            )}
          </div>

          <LocationPin
            point={point}
            onChange={setPoint}
            near={[form.localityPublic, form.city, form.state, form.pincode].filter(Boolean).join(', ')}
          />

          {isFurnished && <FurnishingItemsPicker items={items} onChange={setItems} />}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" size="sm" className="text-xs" disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save changes'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() => setIsEditing(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
