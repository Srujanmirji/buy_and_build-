import { useId, useState } from 'react';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import {
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
} from '../../../../shared/api/listings.api';
import { MAX_PHOTOS, suggestedTitle, type OwnerListingDraft } from '../../post-property';
import { PostMedia } from './PostMedia';
import { TextField } from './PostFields';

/** A photo picked but not yet sent: the file, and a local preview of it. */
export interface PickedPhoto {
  id: string;
  file: File;
  url: string;
}

interface PhotosStepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
  photos: PickedPhoto[];
  onPhotosChange: (photos: PickedPhoto[]) => void;
  photoProblem: string;
  onPhotoProblem: (message: string) => void;
  video: File | null;
  voiceOver: File | null;
  onVideo: (file: File | null) => void;
  onVoiceOver: (file: File | null) => void;
}

/**
 * Photos and a title — then a preview of the
 * card buyers will see, so nothing about it is a surprise.
 */
export function PhotosStep({
  draft,
  errors,
  update,
  photos,
  onPhotosChange,
  photoProblem,
  onPhotoProblem,
  video,
  voiceOver,
  onVideo,
  onVoiceOver,
}: PhotosStepProps) {
  const inputId = useId();
  const [isDragging, setIsDragging] = useState(false);
  const suggestion = suggestedTitle(draft);

  const add = (files: FileList | null) => {
    if (!files) return;
    const picked = [...files];
    const accepted = picked.filter(
      (file) =>
        (LISTING_PHOTO_TYPES as readonly string[]).includes(file.type) && file.size <= LISTING_PHOTO_MAX_BYTES,
    );
    const room = MAX_PHOTOS - photos.length;
    const kept = accepted.slice(0, Math.max(0, room));

    const problems = [
      accepted.length < picked.length ? 'Some files were skipped: photos must be JPEG, PNG or WebP, under 8 MB.' : '',
      accepted.length > kept.length ? `Up to ${MAX_PHOTOS} photos — the rest were left out.` : '',
    ].filter(Boolean);
    onPhotoProblem(problems.join(' '));

    onPhotosChange([
      ...photos,
      ...kept.map((file) => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) })),
    ]);
  };

  const remove = (id: string) => {
    const gone = photos.find((photo) => photo.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    onPhotosChange(photos.filter((photo) => photo.id !== id));
  };

  const makeCover = (id: string) => {
    const chosen = photos.find((photo) => photo.id === id);
    if (chosen) onPhotosChange([chosen, ...photos.filter((photo) => photo.id !== id)]);
  };

  return (
    <div className="property-post-photos-layout">
      <div className="property-post-photos-form">
        <div className="property-post-field">
          <span className="property-post-label" id={`${inputId}-label`}>
            Photos <span className="property-post-optional">(optional, up to {MAX_PHOTOS})</span>
          </span>
          <p className="property-post-hint">
            Listings with photos get far more calls. The first one is the cover.
          </p>
          <input
            id={inputId}
            className="property-post-file"
            type="file"
            accept={LISTING_PHOTO_TYPES.join(',')}
            multiple
            aria-labelledby={`${inputId}-label`}
            onChange={(event) => {
              add(event.target.files);
              // Picking the same file again after removing it should work.
              event.target.value = '';
            }}
          />
          {/* After the input, so its keyboard focus can show on this label. */}
          {/* Dropped photos take the same checks as picked ones. */}
          <label
            className="property-post-upload"
            htmlFor={inputId}
            data-dragging={isDragging}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              add(event.dataTransfer.files);
            }}
          >
            <MarketplaceIcon name="upload" className="property-post-upload-icon" />
            <span>Add photos</span>
            <small>or drag them here · JPEG, PNG or WebP, up to 8MB each</small>
          </label>
          {photoProblem ? (
            <p className="property-post-error" role="status">
              {photoProblem}
            </p>
          ) : null}

          {photos.length > 0 ? (
            <ul className="property-post-thumbs" aria-label="Photos you picked">
              {photos.map((photo, index) => (
                <li key={photo.id}>
                  <img src={photo.url} alt={`Photo ${index + 1}`} />
                  {index === 0 ? <span className="property-post-cover">Cover</span> : null}
                  <div>
                    {index > 0 ? (
                      <button type="button" onClick={() => makeCover(photo.id)}>
                        Make cover<span className="sr-only">, photo {index + 1}</span>
                      </button>
                    ) : null}
                    <button type="button" onClick={() => remove(photo.id)}>
                      Remove<span className="sr-only"> photo {index + 1}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <PostMedia video={video} voiceOver={voiceOver} onVideo={onVideo} onVoiceOver={onVoiceOver} />

        <TextField
          id="post-title"
          label="Listing title"
          maxLength={200}
          value={draft.title}
          onChange={(title) => update({ title })}
          hint={
            draft.title.trim() === suggestion ? undefined : (
              <button type="button" className="property-post-textlink" onClick={() => update({ title: suggestion })}>
                Use “{suggestion}”
              </button>
            )
          }
          error={errors.title}
        />

        <div className="property-post-field">
          <label htmlFor="post-description">
            Description <span className="property-post-optional">(optional)</span>
          </label>
          <textarea
            id="post-description"
            rows={4}
            maxLength={5000}
            value={draft.description}
            onChange={(event) => update({ description: event.target.value })}
            placeholder="What makes it a good place to live: light, neighbours, water supply, how far the bus stop is."
          />
        </div>
      </div>

    </div>
  );
}

