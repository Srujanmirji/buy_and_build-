import { useEffect, useId, useState } from 'react';
import type { ListingVideo, ListingVoiceOver } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchListingVideo, removeListingVideo, uploadListingVideo, type StreamedMedia } from '../api/listings.api';
import { LISTING_VIDEO_MAX_BYTES, LISTING_VIDEO_TYPES, VOICE_OVER_TYPES, asVoiceOver } from '../lib/listing-video';
import { VoiceRecorder } from './VoiceRecorder';

type Status = { state: 'idle' } | { state: 'uploading'; fraction: number } | { state: 'removing' };

const COPY = {
  video: {
    heading: 'Video',
    hint: 'A short walk-through, MP4 or WebM, up to 50MB. Buyers see it beside your photos.',
    add: 'Add a video',
    replace: 'Replace video',
    remove: 'Remove video',
    accept: LISTING_VIDEO_TYPES.join(','),
  },
  'voice-over': {
    heading: 'Voice-over',
    hint: 'Describe the property in your own words: record it here, or choose an MP3, M4A or WebM file up to 10MB.',
    add: 'Choose an audio file',
    replace: 'Choose another file',
    remove: 'Remove voice-over',
    accept: [...VOICE_OVER_TYPES, 'audio/x-m4a', '.m4a', '.mp3'].join(','),
  },
} as const;

/** The file to upload, or a sentence saying why it cannot be. */
function checked(file: File, media: StreamedMedia): File | string {
  if (media === 'voice-over') return asVoiceOver(file);
  if (!(LISTING_VIDEO_TYPES as readonly string[]).includes(file.type)) return 'Choose an MP4 or WebM video.';
  if (file.size > LISTING_VIDEO_MAX_BYTES) {
    return `That video is ${Math.round(file.size / 1024 / 1024)}MB. The limit is 50MB; a shorter clip will fit.`;
  }
  return file;
}

/**
 * A listing's one video (or voice-over): add it, replace it, or remove it. Saves at once,
 * apart from the details form, since the file goes up in pieces as it is sent.
 */
export function ListingVideoManager({ listingId, media = 'video' }: { listingId: string; media?: StreamedMedia }) {
  const inputId = useId();
  const copy = COPY[media];
  const [video, setVideo] = useState<ListingVideo | ListingVoiceOver | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const [error, setError] = useState('');

  useEffect(() => {
    fetchListingVideo(listingId, media)
      .then(setVideo)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : `Could not load the ${media}.`))
      .finally(() => setIsLoaded(true));
  }, [listingId, media]);

  const upload = async (picked: File) => {
    setError('');
    const file = checked(picked, media);
    if (typeof file === 'string') {
      setError(file);
      return;
    }
    setStatus({ state: 'uploading', fraction: 0 });
    try {
      setVideo(
        await uploadListingVideo(listingId, file, (fraction) => setStatus({ state: 'uploading', fraction }), media),
      );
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
      await removeListingVideo(listingId, media);
      setVideo(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : `Could not remove the ${media}.`);
    } finally {
      setStatus({ state: 'idle' });
    }
  };

  const isBusy = status.state !== 'idle';

  return (
    <section aria-labelledby={`${inputId}-heading`} className="space-y-2">
      <h3 id={`${inputId}-heading`} className="text-sm font-bold text-on-surface">
        {copy.heading} <span className="font-normal text-on-surface-variant">(optional)</span>
      </h3>
      <p className="text-xs text-on-surface-variant">{copy.hint}</p>

      {video && media === 'video' && (
        <video controls preload="metadata" src={video.url} className="w-full max-w-md rounded-xl bg-slate-900">
          <track kind="captions" />
        </video>
      )}
      {video && media === 'voice-over' && (
        <audio controls preload="metadata" src={video.url} className="w-full max-w-md" aria-label="Your voice-over" />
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
            {video ? copy.replace : copy.add}
            <input
              id={inputId}
              type="file"
              accept={copy.accept}
              className="sr-only"
              disabled={isBusy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void upload(file);
              }}
            />
          </label>
          {media === 'voice-over' && (
            <VoiceRecorder
              onRecorded={(file) => void upload(file)}
              onProblem={setError}
              disabled={isBusy}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant px-4 text-xs font-bold text-on-surface focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
            />
          )}
          {video && (
            <Button variant="ghost" size="md" className="text-xs" disabled={isBusy} onClick={() => void remove()}>
              {status.state === 'removing' ? 'Removing…' : copy.remove}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
