import { useEffect, useId, useState } from 'react';
import type { ListingVideo } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchListingVideo, removeListingVideo, uploadListingVideo } from '../api/listings.api';
import { LISTING_VIDEO_MAX_BYTES, LISTING_VIDEO_TYPES } from '../lib/listing-video';

type Status = { state: 'idle' } | { state: 'uploading'; fraction: number } | { state: 'removing' };

/**
 * A listing's one video: add it, replace it, or remove it. Saves at once,
 * apart from the details form, since the file goes up in pieces as it is sent.
 */
export function ListingVideoManager({ listingId }: { listingId: string }) {
  const inputId = useId();
  const [video, setVideo] = useState<ListingVideo | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const [error, setError] = useState('');

  useEffect(() => {
    fetchListingVideo(listingId)
      .then(setVideo)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load the video.'))
      .finally(() => setIsLoaded(true));
  }, [listingId]);

  const upload = async (file: File) => {
    setError('');
    if (!(LISTING_VIDEO_TYPES as readonly string[]).includes(file.type)) {
      setError('Choose an MP4 or WebM video.');
      return;
    }
    if (file.size > LISTING_VIDEO_MAX_BYTES) {
      setError(`That video is ${Math.round(file.size / 1024 / 1024)}MB. The limit is 50MB; a shorter clip will fit.`);
      return;
    }
    setStatus({ state: 'uploading', fraction: 0 });
    try {
      setVideo(await uploadListingVideo(listingId, file, (fraction) => setStatus({ state: 'uploading', fraction })));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'The upload stopped. Try again.');
    } finally {
      setStatus({ state: 'idle' });
    }
  };

  const remove = async () => {
    setError('');
    setStatus({ state: 'removing' });
    try {
      await removeListingVideo(listingId);
      setVideo(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not remove the video.');
    } finally {
      setStatus({ state: 'idle' });
    }
  };

  const isBusy = status.state !== 'idle';

  return (
    <section aria-labelledby={`${inputId}-heading`} className="space-y-2">
      <h3 id={`${inputId}-heading`} className="text-sm font-bold text-on-surface">
        Video <span className="font-normal text-on-surface-variant">(optional)</span>
      </h3>
      <p className="text-xs text-on-surface-variant">
        A short walk-through, MP4 or WebM, up to 50MB. Buyers see it beside your photos.
      </p>

      {video && (
        <video controls preload="metadata" src={video.url} className="w-full max-w-md rounded-xl bg-slate-900">
          <track kind="captions" />
        </video>
      )}

      {status.state === 'uploading' && (
        <div role="status" className="space-y-1">
          <progress value={status.fraction} max={1} className="w-full max-w-md" aria-label="Upload progress" />
          <p className="text-xs font-semibold text-on-surface">Uploading… {Math.round(status.fraction * 100)}%</p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}

      {isLoaded && (
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={inputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-outline-variant px-4 text-xs font-bold text-on-surface has-[:disabled]:cursor-wait has-[:disabled]:opacity-60 focus-within:ring-2 focus-within:ring-primary"
          >
            {video ? 'Replace video' : 'Add a video'}
            <input
              id={inputId}
              type="file"
              accept={LISTING_VIDEO_TYPES.join(',')}
              className="sr-only"
              disabled={isBusy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void upload(file);
              }}
            />
          </label>
          {video && (
            <Button variant="ghost" size="md" className="text-xs" disabled={isBusy} onClick={() => void remove()}>
              {status.state === 'removing' ? 'Removing…' : 'Remove video'}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
