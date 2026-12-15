import { useEffect, useId, useState } from 'react';
import {
  LISTING_VIDEO_TYPES,
  LISTING_VOICE_OVER_TYPES,
  videoProblem,
  voiceOverProblem,
} from '@buybuild/utils/listing-form/post-video';
import { ListingVideoManager } from '../../../../shared/components/ListingVideoManager';
import { TextField } from './PostFields';

/** A local preview of a picked file, released when it changes or the page closes. */
function usePreview(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

interface PostMediaProps {
  video: File | null;
  onVideo: (file: File | null) => void;
  voiceOver: File | null;
  onVoiceOver: (file: File | null) => void;
  videoUrl: string;
  onVideoUrl: (videoUrl: string) => void;
  videoUrlError?: string;
  /** Editing a posted listing: its video and voice-over save at once, so they are managed in place. */
  listingId?: string;
}

/**
 * A walk-through video, a voice-over and a YouTube link. The files are kept on
 * the page until the listing exists, then sent after the photos; the link is
 * part of the draft.
 */
export function PostMedia({
  video,
  onVideo,
  voiceOver,
  onVoiceOver,
  videoUrl,
  onVideoUrl,
  videoUrlError,
  listingId,
}: PostMediaProps) {
  const videoId = useId();
  const voiceId = useId();
  // Shown under the picker it is about.
  const [problem, setProblem] = useState<{ at: 'video' | 'voice'; text: string } | null>(null);
  const videoPreview = usePreview(video);
  const voicePreview = usePreview(voiceOver);

  const pickVideo = (file: File | undefined) => {
    setProblem(null);
    if (!file) return;
    const text = videoProblem(file);
    if (text) setProblem({ at: 'video', text });
    else onVideo(file);
  };

  const pickVoiceOver = (file: File | undefined) => {
    setProblem(null);
    if (!file) return;
    const text = voiceOverProblem(file);
    if (text) setProblem({ at: 'voice', text });
    else onVoiceOver(file);
  };

  const problemFor = (at: 'video' | 'voice', id: string) =>
    problem?.at === at ? (
      <p className="property-post-error" role="status" id={`${id}-error`}>
        {problem.text}
      </p>
    ) : null;

  const youTube = (
    <TextField
      id="post-video-url"
      label="YouTube link"
      optional
      inputMode="url"
      maxLength={2000}
      value={videoUrl}
      onChange={onVideoUrl}
      hint="A walkthrough on YouTube. Paste the link from Share."
      error={videoUrlError}
    />
  );

  if (listingId) {
    return (
      <>
        <ListingVideoManager listingId={listingId} />
        <ListingVideoManager listingId={listingId} media="voice-over" />
        {youTube}
      </>
    );
  }

  return (
    <>
      <div className="property-post-field">
        <span className="property-post-label" id={`${videoId}-label`}>
          Video <span className="property-post-optional">(optional)</span>
        </span>
        <p className="property-post-hint">A short walk-through, MP4 or WebM, up to 50MB.</p>
        {videoPreview ? (
          <div className="property-post-media">
            <video controls preload="metadata" src={videoPreview} aria-label="Your video">
              <track kind="captions" />
            </video>
            <button type="button" className="property-post-textlink" onClick={() => onVideo(null)}>
              Remove video
            </button>
          </div>
        ) : null}
        <input
          id={videoId}
          className="property-post-file"
          type="file"
          accept={LISTING_VIDEO_TYPES.join(',')}
          aria-labelledby={`${videoId}-label ${videoId}-pick`}
          aria-describedby={problem?.at === 'video' ? `${videoId}-error` : undefined}
          onChange={(event) => {
            pickVideo(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <label className="property-post-upload" htmlFor={videoId} id={`${videoId}-pick`}>
          {video ? 'Choose another video' : 'Add a video'}
        </label>
        {problemFor('video', videoId)}
      </div>

      <div className="property-post-field">
        <span className="property-post-label" id={`${voiceId}-label`}>
          Voice-over <span className="property-post-optional">(optional)</span>
        </span>
        <p className="property-post-hint">Talk buyers through the place in your own voice. MP3, M4A or WebM, up to 10MB.</p>
        {voicePreview ? (
          <div className="property-post-media">
            <audio controls preload="metadata" src={voicePreview} aria-label="Your voice-over" />
            <button type="button" className="property-post-textlink" onClick={() => onVoiceOver(null)}>
              Remove voice-over
            </button>
          </div>
        ) : null}
        <input
          id={voiceId}
          className="property-post-file"
          type="file"
          accept={LISTING_VOICE_OVER_TYPES.join(',')}
          aria-labelledby={`${voiceId}-label ${voiceId}-pick`}
          aria-describedby={problem?.at === 'voice' ? `${voiceId}-error` : undefined}
          onChange={(event) => {
            pickVoiceOver(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <label className="property-post-upload" htmlFor={voiceId} id={`${voiceId}-pick`}>
          {voiceOver ? 'Choose another recording' : 'Add a voice-over'}
        </label>
        {problemFor('voice', voiceId)}
      </div>

      {youTube}
    </>
  );
}
