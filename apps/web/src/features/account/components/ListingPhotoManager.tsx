import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { Listing, OwnListingPhoto } from '@buybuild/contracts/types';
import {
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
  MAX_FLOOR_PLANS,
  MAX_PHOTOS,
  deleteListingPhoto,
  fetchListingPhotos,
  setListingCover,
  setListingPhotoTag,
  uploadListingPhoto,
} from '../../../shared/api/listings.api';
import { PhotoTagSelect } from '../../../shared/components/PhotoTagSelect';
import { propertyKind } from '@buybuild/utils/listing-form/property-kind';

interface ListingPhotoManagerProps {
  listingId: string;
  title: string;
  /** Which tags fit its photos. */
  propertyType: Listing['propertyType'];
  /** After any change, so the card can show the new cover. */
  onChanged: () => void;
}

const BUTTON =
  'min-h-[44px] rounded-lg border border-outline-variant px-3 text-xs font-bold text-on-surface hover:bg-surface-container-low';
const REMOVE_BUTTON =
  'min-h-[44px] rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-700 hover:bg-rose-50';
const ADD_LABEL =
  'inline-flex min-h-[44px] cursor-pointer items-center rounded-xl bg-primary-container px-4 text-sm font-black text-on-primary-container has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary';

/**
 * An owner's photos and floor plans of one listing, after posting: add more,
 * say what each photo shows, pick the cover, remove one. A photo our team took
 * down stays listed with the reason until the owner deletes it.
 */
export function ListingPhotoManager({ listingId, title, propertyType, onChanged }: ListingPhotoManagerProps) {
  const [media, setMedia] = useState<OwnListingPhoto[] | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  /** Files sent out of those picked, while they go up. */
  const [sent, setSent] = useState<{ done: number; total: number } | null>(null);
  const sending = useRef<AbortController | null>(null);
  const kind = propertyKind(propertyType);
  const uid = useId();
  const controlId = (control: 'remove' | 'cover' | 'picker', id: string) => `${uid}-${control}-${id}`;
  /** Where focus goes once the list is drawn again: the pressed button is gone or has moved. */
  const focusAfter = useRef('');
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => {
    if (!focusAfter.current) return;
    document.getElementById(focusAfter.current)?.focus();
    focusAfter.current = '';
  }, [focusTick]);

  const load = useCallback(async () => {
    setError('');
    try {
      setMedia(await fetchListingPhotos(listingId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the photos.');
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  const photos = (media ?? []).filter((item) => item.kind === 'photo');
  const livePhotos = photos.filter((item) => item.removedReason === null);
  const floorPlans = (media ?? []).filter((item) => item.kind === 'floor_plan');
  const livePlans = floorPlans.filter((item) => item.removedReason === null);

  /** `note` is shown along with the outcome, e.g. that some picked files were skipped. True if the work went through. */
  async function run(work: () => Promise<void>, done: string, note = ''): Promise<boolean> {
    setIsBusy(true);
    setError('');
    setStatus('');
    let problem = note;
    let isDone = false;
    try {
      try {
        await work();
        setStatus(done);
        isDone = true;
      } catch (cause) {
        problem = cause instanceof Error ? cause.message : 'That did not work. Try again.';
      }
      // Reloaded after a failure too: uploads before the failed one did arrive.
      await load();
      onChanged();
      if (problem) setError(problem);
    } finally {
      setIsBusy(false);
    }
    return isDone;
  }

  /** Runs a remove or cover change, then puts focus on `next`, or back on `self` if it failed. */
  async function runThenFocus(work: () => Promise<void>, done: string, self: string, next: string) {
    const isDone = await run(work, done);
    focusAfter.current = isDone ? next : self;
    setFocusTick((tick) => tick + 1);
  }

  const isSure = (what: 'photo' | 'floor plan') => window.confirm(`Delete this ${what}? It cannot be brought back.`);

  /** After a remove: the next one's Remove, else the previous one's, else the picker. */
  const afterRemove = (list: readonly OwnListingPhoto[], index: number, picker: string) => {
    const neighbour = list[index + 1] ?? list[index - 1];
    return neighbour ? controlId('remove', neighbour.id) : picker;
  };

  function add(files: FileList | null, as: 'photo' | 'floor_plan') {
    const picked = [...(files ?? [])];
    const [max, have, noun] =
      as === 'photo' ? [MAX_PHOTOS, livePhotos.length, 'photos'] : [MAX_FLOOR_PLANS, livePlans.length, 'floor plans'];
    const room = Math.max(0, max - have);
    const usable = picked.filter(
      (file) => (LISTING_PHOTO_TYPES as readonly string[]).includes(file.type) && file.size <= LISTING_PHOTO_MAX_BYTES,
    );
    const skipped =
      usable.length < picked.length ? `Some files were skipped: ${noun} must be JPEG, PNG or WebP, up to 8 MB each.` : '';
    if (usable.length === 0) {
      setError(skipped);
      return;
    }
    void run(
      async () => {
        const batch = usable.slice(0, room);
        const controller = new AbortController();
        sending.current = controller;
        try {
          // One at a time, so they keep the order they were picked in.
          for (const [done, file] of batch.entries()) {
            setSent({ done, total: batch.length });
            controller.signal.throwIfAborted();
            await uploadListingPhoto(listingId, file, { kind: as, signal: controller.signal });
          }
        } catch (cause) {
          // Never sent again by itself: it may have arrived, and the reloaded list shows what did.
          if (controller.signal.aborted) throw new Error('Upload cancelled. The list shows what arrived.', { cause });
          throw cause;
        } finally {
          setSent(null);
        }
      },
      usable.length > room
        ? `Added ${room}; a listing holds ${max} ${noun}.`
        : as === 'photo'
          ? 'Photos added.'
          : 'Floor plans added.',
      skipped,
    );
  }

  const picker = (as: 'photo' | 'floor_plan', label: string, isFull: boolean) => (
    <label className={ADD_LABEL}>
      {label}
      <input
        id={controlId('picker', as)}
        type="file"
        accept={LISTING_PHOTO_TYPES.join(',')}
        multiple
        className="sr-only"
        disabled={isBusy || isFull}
        onChange={(event) => {
          add(event.target.files, as);
          event.target.value = '';
        }}
      />
    </label>
  );

  const removedNote = (item: OwnListingPhoto) => (
    <p className="text-xs font-semibold text-on-surface-variant">Removed by Buy N Build: {item.removedReason}</p>
  );

  return (
    <section aria-label={`Photos of ${title}`} className="rounded-xl border border-outline-variant p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-on-surface">
          Photos{media ? ` · ${livePhotos.length} of ${MAX_PHOTOS}` : ''}
        </p>
        {picker('photo', 'Add photos', livePhotos.length >= MAX_PHOTOS)}
      </div>

      {error && (
        <p role="alert" className="text-sm font-bold text-error">
          {error}
        </p>
      )}
      <p role="status" className="text-xs font-semibold text-on-surface-variant">
        {sent
          ? `Uploading ${sent.done + 1} of ${sent.total} (${Math.round((sent.done / sent.total) * 100)}% done)…`
          : isBusy
            ? 'Saving…'
            : status}
      </p>
      {sent && (
        <div className="flex flex-wrap items-center gap-3">
          <progress value={sent.done} max={sent.total} className="w-full max-w-md" aria-label="Upload progress" />
          <button type="button" onClick={() => sending.current?.abort()} className={BUTTON}>
            Cancel upload
          </button>
        </div>
      )}

      {media === null ? (
        error ? (
          <button type="button" onClick={() => void load()} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold">
            Try again
          </button>
        ) : (
          <p className="text-sm text-on-surface-variant">Loading photos…</p>
        )
      ) : (
        <>
          {photos.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No photos yet. Buyers scroll past listings without one.</p>
          ) : (
            <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {photos.map((photo, index) => {
                const isRemoved = photo.removedReason !== null;
                return (
                  <li key={photo.id} className="space-y-2">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
                      <img
                        src={photo.url}
                        loading="lazy"
                        alt={`${title}, photo ${index + 1}`}
                        className={isRemoved ? 'h-full w-full object-cover opacity-40' : 'h-full w-full object-cover'}
                      />
                      {photo.isCover && (
                        <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-xs font-bold text-white">
                          Cover
                        </span>
                      )}
                    </div>
                    {isRemoved ? (
                      removedNote(photo)
                    ) : (
                      <PhotoTagSelect
                        className="grid gap-1 text-xs font-bold text-on-surface-variant [&_select]:min-h-[44px] [&_select]:rounded-lg [&_select]:border [&_select]:border-outline-variant [&_select]:bg-surface [&_select]:px-2 [&_select]:text-base [&_select]:font-normal [&_select]:text-on-surface"
                        kind={kind}
                        value={photo.tag}
                        // Never disabled while saving: arrow keys on a closed select change it once per
                        // press, and disabling the focused select would throw keyboard focus to the page.
                        onChange={(tag) => {
                          setMedia((current) =>
                            current && current.map((item) => (item.id === photo.id ? { ...item, tag } : item)),
                          );
                          void run(() => setListingPhotoTag(listingId, photo.id, tag), 'Photo updated.');
                        }}
                        photoName={`photo ${index + 1}`}
                      />
                    )}
                    <div className="flex flex-wrap gap-2">
                      {!photo.isCover && !isRemoved && (
                        <button
                          type="button"
                          id={controlId('cover', photo.id)}
                          disabled={isBusy}
                          // Reloaded cover first, where it has a Remove but no Make cover.
                          onClick={() =>
                            void runThenFocus(
                              () => setListingCover(listingId, photo.id),
                              'Cover changed.',
                              controlId('cover', photo.id),
                              controlId('remove', photo.id),
                            )
                          }
                          aria-label={`Make photo ${index + 1} the cover`}
                          className={BUTTON}
                        >
                          Make cover
                        </button>
                      )}
                      <button
                        type="button"
                        id={controlId('remove', photo.id)}
                        disabled={isBusy}
                        onClick={() => {
                          if (!isSure('photo')) return;
                          void runThenFocus(
                            () => deleteListingPhoto(listingId, photo.id),
                            'Photo removed.',
                            controlId('remove', photo.id),
                            afterRemove(photos, index, controlId('picker', 'photo')),
                          );
                        }}
                        aria-label={`Remove photo ${index + 1}`}
                        className={REMOVE_BUTTON}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-3">
            <p className="text-sm font-bold text-on-surface">
              Floor plans · {livePlans.length} of {MAX_FLOOR_PLANS}
            </p>
            {picker('floor_plan', 'Add floor plans', livePlans.length >= MAX_FLOOR_PLANS)}
          </div>
          {floorPlans.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No floor plans yet.</p>
          ) : (
            <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {floorPlans.map((plan, index) => (
                <li key={plan.id} className="space-y-2">
                  <div className="aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
                    <img
                      src={plan.url}
                      loading="lazy"
                      alt={`${title}, floor plan ${index + 1}`}
                      className={plan.removedReason === null ? 'h-full w-full object-contain' : 'h-full w-full object-contain opacity-40'}
                    />
                  </div>
                  {plan.removedReason === null ? null : removedNote(plan)}
                  <button
                    type="button"
                    id={controlId('remove', plan.id)}
                    disabled={isBusy}
                    onClick={() => {
                      if (!isSure('floor plan')) return;
                      void runThenFocus(
                        () => deleteListingPhoto(listingId, plan.id),
                        'Floor plan removed.',
                        controlId('remove', plan.id),
                        afterRemove(floorPlans, index, controlId('picker', 'floor_plan')),
                      );
                    }}
                    aria-label={`Remove floor plan ${index + 1}`}
                    className={REMOVE_BUTTON}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
