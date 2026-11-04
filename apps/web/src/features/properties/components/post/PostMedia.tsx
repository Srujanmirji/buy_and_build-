import { useEffect, useId, useState } from 'react';
import { VoiceRecorder } from '../../../../shared/components/VoiceRecorder';
import {
  LISTING_VIDEO_MAX_BYTES,
  LISTING_VIDEO_TYPES,
  VOICE_OVER_TYPES,
  asVoiceOver,
} from '../../../../shared/lib/listing-video';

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
  voiceOver: File | null;
  onVideo: (file: File | null) => void;
  onVoiceOver: (file: File | null) => void;
}

/**
 * A walk-through video and the owner describing the place in their own voice.
 * Kept on the page until the listing exists, then sent after the photos.
 */
export function PostMedia({ video, voiceOver, onVideo, onVoiceOver }: PostMediaProps) {
  const videoId = useId();
  const audioId = useId();
  const [problem, setProblem] = useState('');
  const videoUrl = usePreview(video);
  const audioUrl = usePreview(voiceOver);

  const pickVideo = (file: File | undefined) => {
    setProblem('');
    if (!file) return;
    if (!(LISTING_VIDEO_TYPES as readonly string[]).includes(file.type)) {
      setProblem('Choose an MP4 or WebM video.');
    } else if (file.size > LISTING_VIDEO_MAX_BYTES) {
      setProblem(
        `That video is ${Math.round(file.size / 1024 / 1024)}MB. The limit is 50MB; a shorter clip will fit.`,
      );
    } else {
      onVideo(file);
    }
  };

  const pickAudio = (file: File | undefined) => {
    setProblem('');
    if (!file) return;
    const checked = asVoiceOver(file);
    if (typeof checked === 'string') setProblem(checked);
    else onVoiceOver(checked);
  };

  return (
    <>
      <div className="property-post-field">
        <span className="property-post-label" id={`${videoId}-label`}>
          Video <span className="property-post-optional">(optional)</span>
        </span>
        <p className="property-post-hint">A short walk-through, MP4 or WebM, up to 50MB.</p>
        {videoUrl ? (
          <div className="property-post-media">
            <video controls preload="metadata" src={videoUrl} aria-label="Your video">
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
          aria-labelledby={`${videoId}-label`}
          onChange={(event) => {
            pickVideo(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <label className="property-post-upload" htmlFor={videoId}>
          {video ? 'Choose another video' : 'Add a video'}
        </label>
      </div>

      <div className="property-post-field">
        <span className="property-post-label" id={`${audioId}-label`}>
          Voice-over <span className="property-post-optional">(optional)</span>
        </span>
        <p className="property-post-hint">
          Tell buyers about the place in your own words: what you like about it, the neighbours, the
          water. Record it here, or choose an MP3, M4A or WebM file up to 10MB.
        </p>
        {audioUrl ? (
          <div className="property-post-media">
            <audio controls preload="metadata" src={audioUrl} aria-label="Your voice-over" />
            <button
              type="button"
              className="property-post-textlink"
              onClick={() => onVoiceOver(null)}
            >
              Remove voice-over
            </button>
          </div>
        ) : null}
        <div className="property-post-media-actions">
          <VoiceRecorder
            className="property-post-upload"
            onRecorded={(file) => onVoiceOver(file)}
            onProblem={setProblem}
          />
          <input
            id={audioId}
            className="property-post-file"
            type="file"
            accept={[...VOICE_OVER_TYPES, 'audio/x-m4a', '.m4a', '.mp3'].join(',')}
            aria-labelledby={`${audioId}-label`}
            onChange={(event) => {
              pickAudio(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <label className="property-post-upload" htmlFor={audioId}>
            {voiceOver ? 'Choose another file' : 'Choose an audio file'}
          </label>
        </div>
      </div>

      {problem ? (
        <p className="property-post-error" role="status">
          {problem}
        </p>
      ) : null}
    </>
  );
}
