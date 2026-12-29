import { useEffect, useId, useRef, useState } from 'react';
import type { ListingVideo, ListingVoiceOver } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchListingVideo, removeListingVideo, uploadListingVideo, type StreamedMedia } from '../api/listings.api';
import {
  LISTING_VIDEO_TYPES,
  LISTING_VOICE_OVER_TYPES,
  videoProblem,
  voiceOverProblem,
} from '@buybuild/utils/listing-form/post-video';

type Status = { state: 'idle' } | { state: 'uploading'; fraction: number } | { state: 'removing' };

/** What differs between a listing's video and its voice-over. */
const MEDIA_LOOK = {
  video: {
    name: 'video',
    heading: 'Video',
    hint: 'A short walk-through, MP4 or WebM, up to 50MB. Buyers see it beside your photos.',
    accept: LISTING_VIDEO_TYPES.join(','),
    problem: videoProblem,
    add: 'Add a video',
    replace: 'Replace video',
    remove: 'Remove video',
  },
  'voice-over': {
    name: 'voice-over',
    heading: 'Voice-over',
    hint: 'Talk buyers through the place in your own voice. MP3, M4A or WebM, up to 10MB.',
    accept: LISTING_VOICE_OVER_TYPES.join(','),
    problem: voiceOverProblem,
    add: 'Add a voice-over',
    replace: 'Replace voice-over',
    remove: 'Remove voice-over',
  },
} as const;

/**
 * A listing's one video (or voice-over): add it, replace it, or remove it.
 * Saves at once, apart from the details form, since the file goes up in
 * pieces as it is sent.
 */
export function ListingVideoManager({ listingId, media = 'video' }: { listingId: string; media?: StreamedMedia }) {
  const look = MEDIA_LOOK[media];
  const inputId = useId();
  const [video, setVideo] = useState<ListingVideo | ListingVoiceOver | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const [error, setError] = useState('');
  const sending = useRef<AbortController | null>(null);

  useEffect(() => {
    fetchListingVideo<StreamedMedia>(listingId, media)
      .then(setVideo)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : `Could not load the ${look.name}.`))
      .finally(() => setIsLoaded(true));
  }, [listingId, media, look.name]);

  const upload = async (file: File) => {
    setError('');
    const problem = look.problem(file);
    if (problem) {
      setError(problem);
      return;
    }
    setStatus({ state: 'uploading', fraction: 0 });
    const controller = new AbortController();
    sending.current = controller;
    try {
      setVideo(
        await uploadListingVideo<StreamedMedia>(listingId, file, (fraction) => setStatus({ state: 'uploading', fraction }), media, controller.signal),
      );
    } catch (cause: unknown) {
      if (controller.signal.aborted) setError('Upload cancelled.');
      else setError(cause instanceof Error ? cause.message : 'The upload stopped. Try again.');
    } finally {
      setStatus({ state: 'idle' });
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete this ${look.name}? It cannot be brought back.`)) return;
    setError('');
    setStatus({ state: 'removing' });
    try {
      await removeListingVideo(listingId, media);
      setVideo(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : `Could not remove the ${look.name}.`);
    } finally {
      setStatus({ state: 'idle' });
    }
  };

  const isBusy = status.state !== 'idle';

  return (
    <section aria-labelledby={`${inputId}-heading`} className="space-y-2">
      <h2 id={`${inputId}-heading`} className="text-sm font-bold text-on-surface">
        {look.heading} <span className="font-normal text-on-surface-variant">(optional)</span>
      </h2>
      <p className="text-xs text-on-surface-variant">{look.hint}</p>

      {video && media === 'video' && (
        <video controls preload="metadata" src={video.url} className="w-full max-w-md rounded-xl bg-slate-900">
          <track kind="captions" />
        </video>
      )}
      {video && media === 'voice-over' && (
        <audio controls preload="metadata" src={video.url} aria-label="Your voice-over" className="w-full max-w-md" />
      )}

      {status.state === 'uploading' && (
        <div role="status" className="space-y-1">
          <progress value={status.fraction} max={1} className="w-full max-w-md" aria-label="Upload progress" />
          <p className="text-xs font-semibold text-on-surface">
            {status.fraction < 1 ? `Uploading… ${Math.round(status.fraction * 100)}%` : 'Finishing…'}
          </p>
          {status.fraction < 1 && (
            <Button variant="outline" size="md" className="min-h-11 text-xs" onClick={() => sending.current?.abort()}>
              Cancel upload
            </Button>
          )}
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
            {video ? look.replace : look.add}
            <input
              id={inputId}
              type="file"
              accept={look.accept}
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
              {status.state === 'removing' ? 'Removing…' : look.remove}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
