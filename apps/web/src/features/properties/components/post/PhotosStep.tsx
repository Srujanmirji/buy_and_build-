import { useId } from 'react';
import { formatArea, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import {
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
} from '../../../../shared/api/listings.api';
import { MAX_PHOTOS, suggestedTitle, type OwnerListingDraft } from '../../post-property';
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
}

/**
 * Photos, a title, and the owner saying it is theirs — then a preview of the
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
}: PhotosStepProps) {
  const inputId = useId();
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
          <label className="property-post-upload" htmlFor={inputId}>
            Add photos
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

        <div className="property-post-field">
          <label className="property-post-check">
            <input
              type="checkbox"
              checked={draft.isOwner}
              onChange={(event) => update({ isOwner: event.target.checked })}
              aria-invalid={errors.isOwner ? true : undefined}
              aria-describedby={errors.isOwner ? 'post-owner-error' : undefined}
            />
            <span>
              I own this property. <a href="/agent">Agent or builder? Use the agent portal.</a>
            </span>
          </label>
          {errors.isOwner ? (
            <p id="post-owner-error" className="property-post-error">
              {errors.isOwner}
            </p>
          ) : null}
        </div>
      </div>

      <ListingPreview draft={draft} cover={photos[0]?.url} title={draft.title.trim() || suggestion} />
    </div>
  );
}

/** The card as buyers will see it in search: what the owner is about to publish. */
function ListingPreview({ draft, cover, title }: { draft: OwnerListingDraft; cover?: string; title: string }) {
  const price = parseRupeesToPaise(draft.price);
  const area = Number(draft.area.replace(/[,\s]/g, ''));

  return (
    <aside className="property-post-preview" aria-label="How your listing will look">
      <p className="property-post-preview-label">How buyers will see it</p>
      <div className="property-post-preview-card">
        <div className="property-post-preview-image">
          {cover ? <img src={cover} alt="" /> : <span>No photo yet</span>}
        </div>
        <div className="property-post-preview-body">
          <strong>
            {price === null
              ? 'Price not set'
              : `${formatPropertyPrice(price)}${draft.purpose === 'rent' ? ' / month' : ''}`}
          </strong>
          <p>{title}</p>
          <small>
            {[draft.locality.trim(), draft.city].filter(Boolean).join(', ') || 'Locality not set'}
            {Number.isInteger(area) && area > 0 ? ` · ${formatArea(area)}` : ''}
          </small>
        </div>
      </div>
    </aside>
  );
}
