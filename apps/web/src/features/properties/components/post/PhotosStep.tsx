import { useId, useState } from 'react';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import {
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
} from '../../../../shared/api/listings.api';
import { propertyKind } from '../../amenities';
import { takesFloorPlans } from '../../../../shared/lib/photo-tags';
import { MAX_FLOOR_PLANS, MAX_PHOTOS, suggestedTitle, type OwnerListingDraft } from '../../post-property';
import { PhotoTagSelect } from '../../../../shared/components/PhotoTagSelect';
import { PostMedia } from './PostMedia';
import { TextArea, TextField } from './PostFields';
import { photoAt } from '../../../../shared/lib/photo-size';

/** A photo or floor plan picked but not yet sent: the file, a local preview, and what it shows. */
export interface PickedPhoto {
  id: string;
  file: File;
  url: string;
  kind: 'photo' | 'floor_plan';
  tag: ListingPhotoTag | null;
}

interface PhotosStepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
  photos: PickedPhoto[];
  onPhotosChange: (photos: PickedPhoto[]) => void;
  floorPlans: PickedPhoto[];
  onFloorPlansChange: (floorPlans: PickedPhoto[]) => void;
  photoProblem: string;
  onPhotoProblem: (message: string) => void;
  video: File | null;
  onVideo: (file: File | null) => void;
  voiceOver: File | null;
  onVoiceOver: (file: File | null) => void;
}

/** The picked files that may be sent, up to the room left, and why any were not kept. */
function pick(files: FileList, have: number, max: number, noun: string): { kept: File[]; problem: string } {
  const picked = [...files];
  const accepted = picked.filter(
    (file) =>
      (LISTING_PHOTO_TYPES as readonly string[]).includes(file.type) && file.size <= LISTING_PHOTO_MAX_BYTES,
  );
  const kept = accepted.slice(0, Math.max(0, max - have));
  const problem = [
    accepted.length < picked.length ? `Some files were skipped: ${noun} must be JPEG, PNG or WebP, under 8 MB.` : '',
    accepted.length > kept.length ? `Up to ${max} ${noun} — the rest were left out.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return { kept, problem };
}

const picked = (file: File, kind: PickedPhoto['kind']): PickedPhoto => ({
  id: crypto.randomUUID(),
  file,
  url: URL.createObjectURL(file),
  kind,
  tag: null,
});

/**
 * Photos, floor plans and a title — then a preview of the
 * card buyers will see, so nothing about it is a surprise.
 */
export function PhotosStep({
  draft,
  errors,
  update,
  photos,
  onPhotosChange,
  floorPlans,
  onFloorPlansChange,
  photoProblem,
  onPhotoProblem,
  video,
  onVideo,
  voiceOver,
  onVoiceOver,
}: PhotosStepProps) {
  const inputId = useId();
  const planInputId = useId();
  const [isDragging, setIsDragging] = useState(false);
  const [planProblem, setPlanProblem] = useState('');
  const suggestion = suggestedTitle(draft);
  const kind = propertyKind(draft.propertyType);
  // Floor plans already picked stay listed if the kind changes, so they can be removed.
  const showsFloorPlans = takesFloorPlans(kind) || floorPlans.length > 0;

  const add = (files: FileList | null) => {
    if (!files) return;
    const { kept, problem } = pick(files, photos.length, MAX_PHOTOS, 'photos');
    onPhotoProblem(problem);
    onPhotosChange([...photos, ...kept.map((file) => picked(file, 'photo'))]);
  };

  const addPlans = (files: FileList | null) => {
    if (!files) return;
    const { kept, problem } = pick(files, floorPlans.length, MAX_FLOOR_PLANS, 'floor plans');
    setPlanProblem(problem);
    onFloorPlansChange([...floorPlans, ...kept.map((file) => picked(file, 'floor_plan'))]);
  };

  const remove = (id: string) => {
    const gone = photos.find((photo) => photo.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    onPhotosChange(photos.filter((photo) => photo.id !== id));
  };

  const removePlan = (id: string) => {
    const gone = floorPlans.find((plan) => plan.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    onFloorPlansChange(floorPlans.filter((plan) => plan.id !== id));
  };

  const tag = (id: string, next: ListingPhotoTag | null) =>
    onPhotosChange(photos.map((photo) => (photo.id === id ? { ...photo, tag: next } : photo)));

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
                  <img src={photoAt(photo.url, 480)} alt={`Photo ${index + 1}`} />
                  {index === 0 ? <span className="property-post-cover">Cover</span> : null}
                  <PhotoTagSelect
                    className="property-post-photo-tag"
                    kind={kind}
                    value={photo.tag}
                    onChange={(next) => tag(photo.id, next)}
                    photoName={`photo ${index + 1}`}
                  />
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

        {showsFloorPlans ? (
          <div className="property-post-field">
            <span className="property-post-label" id={`${planInputId}-label`}>
              Floor plans <span className="property-post-optional">(optional, up to {MAX_FLOOR_PLANS})</span>
            </span>
            <p className="property-post-hint">A drawing or photo of the layout. Buyers compare these closely.</p>
            <input
              id={planInputId}
              className="property-post-file"
              type="file"
              accept={LISTING_PHOTO_TYPES.join(',')}
              multiple
              aria-labelledby={`${planInputId}-label`}
              onChange={(event) => {
                addPlans(event.target.files);
                event.target.value = '';
              }}
            />
            <label className="property-post-upload" htmlFor={planInputId}>
              <MarketplaceIcon name="upload" className="property-post-upload-icon" />
              <span>Add floor plans</span>
              <small>JPEG, PNG or WebP, up to 8MB each</small>
            </label>
            {planProblem ? (
              <p className="property-post-error" role="status">
                {planProblem}
              </p>
            ) : null}
            {floorPlans.length > 0 ? (
              <ul className="property-post-thumbs" aria-label="Floor plans you picked">
                {floorPlans.map((plan, index) => (
                  <li key={plan.id}>
                    <img src={photoAt(plan.url, 480)} alt={`Floor plan ${index + 1}`} />
                    <div>
                      <button type="button" onClick={() => removePlan(plan.id)}>
                        Remove<span className="sr-only"> floor plan {index + 1}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <PostMedia
          video={video}
          onVideo={onVideo}
          voiceOver={voiceOver}
          onVoiceOver={onVoiceOver}
          videoUrl={draft.videoUrl}
          onVideoUrl={(videoUrl) => update({ videoUrl })}
          videoUrlError={errors.videoUrl}
        />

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

        <TextArea
          id="post-description"
          label="Description"
          optional
          rows={4}
          maxLength={5000}
          value={draft.description}
          onChange={(description) => update({ description })}
          placeholder="What makes it a good place to live: light, neighbours, water supply, how far the bus stop is."
          error={errors.description}
        />
      </div>

    </div>
  );
}

