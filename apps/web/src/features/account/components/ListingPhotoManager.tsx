import { useCallback, useEffect, useState } from 'react';
import type { ListingPhoto } from '@buybuild/contracts/types';
import {
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
  deleteListingPhoto,
  fetchListingPhotos,
  setListingCover,
  uploadListingPhoto,
} from '../../../shared/api/listings.api';

/** The server refuses more; saying so first saves an upload that would fail. */
const MAX_PHOTOS = 20;

interface ListingPhotoManagerProps {
  listingId: string;
  title: string;
  /** After any change, so the card can show the new cover. */
  onChanged: () => void;
}

/**
 * An owner's photos of one listing, after posting: add more, pick the cover,
 * remove one. Posting was the only time photos could be added before.
 */
export function ListingPhotoManager({ listingId, title, onChanged }: ListingPhotoManagerProps) {
  const [photos, setPhotos] = useState<ListingPhoto[] | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setPhotos(await fetchListingPhotos(listingId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the photos.');
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(work: () => Promise<void>, done: string) {
    setIsBusy(true);
    setError('');
    setStatus('');
    try {
      await work();
      setStatus(done);
      await load();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That did not work. Try again.');
    } finally {
      setIsBusy(false);
    }
  }

  function add(files: FileList | null) {
    const picked = [...(files ?? [])];
    const room = MAX_PHOTOS - (photos?.length ?? 0);
    const usable = picked.filter(
      (file) => (LISTING_PHOTO_TYPES as readonly string[]).includes(file.type) && file.size <= LISTING_PHOTO_MAX_BYTES,
    );
    if (usable.length < picked.length) {
      setError('Some files were skipped: photos must be JPEG, PNG or WebP, up to 8 MB each.');
    }
    if (usable.length === 0) return;
    void run(async () => {
      // One at a time, so they keep the order they were picked in.
      for (const file of usable.slice(0, room)) await uploadListingPhoto(listingId, file);
    }, usable.length > room ? `Added ${room}; a listing holds ${MAX_PHOTOS} photos.` : 'Photos added.');
  }

  return (
    <section aria-label={`Photos of ${title}`} className="rounded-xl border border-outline-variant p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-on-surface">
          Photos{photos ? ` · ${photos.length} of ${MAX_PHOTOS}` : ''}
        </p>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl bg-primary-container px-4 text-sm font-black text-on-primary-container">
          Add photos
          <input
            type="file"
            accept={LISTING_PHOTO_TYPES.join(',')}
            multiple
            className="sr-only"
            disabled={isBusy || (photos?.length ?? 0) >= MAX_PHOTOS}
            onChange={(event) => {
              add(event.target.files);
              event.target.value = '';
            }}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="text-sm font-bold text-error">
          {error}
        </p>
      )}
      <p role="status" className="text-xs font-semibold text-on-surface-variant">
        {isBusy ? 'Saving…' : status}
      </p>

      {photos === null ? (
        error ? (
          <button type="button" onClick={() => void load()} className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold">
            Try again
          </button>
        ) : (
          <p className="text-sm text-on-surface-variant">Loading photos…</p>
        )
      ) : photos.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No photos yet. Buyers scroll past listings without one.</p>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className="space-y-2">
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
                <img src={photo.url} alt={`${title}, photo ${index + 1}`} className="h-full w-full object-cover" />
                {photo.isCover && (
                  <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-xs font-bold text-white">
                    Cover
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {!photo.isCover && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void run(() => setListingCover(listingId, photo.id), 'Cover changed.')}
                    aria-label={`Make photo ${index + 1} the cover`}
                    className="min-h-[44px] rounded-lg border border-outline-variant px-3 text-xs font-bold text-on-surface hover:bg-surface-container-low"
                  >
                    Make cover
                  </button>
                )}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void run(() => deleteListingPhoto(listingId, photo.id), 'Photo removed.')}
                  aria-label={`Remove photo ${index + 1}`}
                  className="min-h-[44px] rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
