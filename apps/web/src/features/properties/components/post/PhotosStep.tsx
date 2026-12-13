import { useEffect, useId, useRef, useState } from 'react';
import { MarketplaceIcon } from '../../../../shared/components/MarketplaceIcon';
import {
  LISTING_PHOTO_MAX_BYTES,
  LISTING_PHOTO_TYPES,
  MAX_FLOOR_PLANS,
  MAX_PHOTOS,
} from '../../../../shared/api/listings.api';
import { propertyKind } from '@buybuild/utils/listing-form/amenities';
import { takesFloorPlans } from '../../../../shared/lib/photo-tags';
import { suggestedTitle, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { PhotoTagSelect } from '../../../../shared/components/PhotoTagSelect';
import { PostMedia } from './PostMedia';
import { TextArea, TextField } from './PostFields';
import { photoAt } from '../../../../shared/lib/photo-size';
import type { DraftPhotos, PickedPhoto } from '../../use-draft-photos';

export type { PickedPhoto } from '../../use-draft-photos';

interface PhotosStepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
  /** Photos and floor plans, each sent to the draft as soon as it is picked. */
  uploads: DraftPhotos;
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

const STATUS_TEXT: Record<PickedPhoto['status'], string> = {
  waiting: 'Waiting to upload',
  uploading: 'Uploading…',
  uploaded: 'Uploaded',
  failed: 'Did not upload',
};

/** One line for the whole set, said as each one lands rather than as bytes move. */
function progress(items: readonly PickedPhoto[]): string {
  const done = items.filter((item) => item.status === 'uploaded').length;
  const going = items.filter((item) => item.status === 'uploading' || item.status === 'waiting').length;
  const failed = items.length - done - going;
  if (going > 0) return `Uploading: ${done} of ${done + going + failed} uploaded.`;
  if (failed > 0) return `${failed} did not upload. Retry, or remove ${failed === 1 ? 'it' : 'them'} to go on.`;
  return done > 0 ? `All ${done} uploaded.` : '';
}

/**
 * Photos, floor plans and a title — then a preview of the
 * card buyers will see, so nothing about it is a surprise.
 */
export function PhotosStep({
  draft,
  errors,
  update,
  uploads,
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
  const { photos, floorPlans } = uploads;
  /** Where focus goes once a remove or cover change has been drawn. */
  const focusAfter = useRef('');
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => {
    if (!focusAfter.current) return;
    document.getElementById(focusAfter.current)?.focus();
    focusAfter.current = '';
  }, [focusTick]);
  const controlId = (control: 'remove' | 'cover', id: string) => `${inputId}-${control}-${id}`;
  const suggestion = suggestedTitle(draft);
  const kind = propertyKind(draft.propertyType);
  // Floor plans already picked stay listed if the kind changes, so they can be removed.
  const showsFloorPlans = takesFloorPlans(kind) || floorPlans.length > 0;

  const add = (files: FileList | null) => {
    if (!files) return;
    const { kept, problem } = pick(files, photos.length, MAX_PHOTOS, 'photos');
    onPhotoProblem(problem);
    uploads.add(kept, 'photo');
  };

  const addPlans = (files: FileList | null) => {
    if (!files) return;
    const { kept, problem } = pick(files, floorPlans.length, MAX_FLOOR_PLANS, 'floor plans');
    setPlanProblem(problem);
    uploads.add(kept, 'floor_plan');
  };

  /** Then focus the next one's Remove, else the previous one's, else the picker; on failure, stay. */
  const remove = async (list: readonly PickedPhoto[], index: number, picker: string) => {
    const photo = list[index]!;
    const neighbour = list[index + 1] ?? list[index - 1];
    const isRemoved = await uploads.remove(photo.id);
    focusAfter.current = isRemoved
      ? neighbour
        ? controlId('remove', neighbour.id)
        : picker
      : controlId('remove', photo.id);
    setFocusTick((tick) => tick + 1);
  };

  /** Then focus the photo in its new place: first, where it has a Remove but no Make cover. */
  const makeCover = async (id: string) => {
    const isCover = await uploads.makeCover(id);
    focusAfter.current = controlId(isCover ? 'remove' : 'cover', id);
    setFocusTick((tick) => tick + 1);
  };

  /** Retry goes away once the photo is waiting again, so focus moves to its Remove. */
  const retry = (id: string) => {
    uploads.retry(id);
    focusAfter.current = controlId('remove', id);
    setFocusTick((tick) => tick + 1);
  };

  const state =(photo: PickedPhoto, name: string) => (
    <p className="property-post-photo-state" data-status={photo.status}>
      {STATUS_TEXT[photo.status]}
      {photo.status === 'failed' ? (
        <button type="button" onClick={() => retry(photo.id)}>
          Retry<span className="sr-only"> {name}</span>
        </button>
      ) : null}
    </p>
  );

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
                  {state(photo, `photo ${index + 1}`)}
                  <PhotoTagSelect
                    className="property-post-photo-tag"
                    kind={kind}
                    value={photo.tag}
                    onChange={(next) => uploads.setTag(photo.id, next)}
                    photoName={`photo ${index + 1}`}
                  />
                  <div>
                    {index > 0 ? (
                      <button
                        type="button"
                        id={controlId('cover', photo.id)}
                        disabled={uploads.busy.has(photo.id)}
                        onClick={() => void makeCover(photo.id)}
                      >
                        Make cover<span className="sr-only">, photo {index + 1}</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      id={controlId('remove', photo.id)}
                      disabled={uploads.busy.has(photo.id)}
                      onClick={() => void remove(photos, index, inputId)}
                    >
                      Remove<span className="sr-only"> photo {index + 1}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {/* Polite, and only when a photo lands or fails: not once per byte. */}
          <p className="property-post-hint" role="status">
            {progress(photos)}
          </p>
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
                    {state(plan, `floor plan ${index + 1}`)}
                    <div>
                      <button
                        type="button"
                        id={controlId('remove', plan.id)}
                        disabled={uploads.busy.has(plan.id)}
                        onClick={() => void remove(floorPlans, index, planInputId)}
                      >
                        Remove<span className="sr-only"> floor plan {index + 1}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="property-post-hint" role="status">
              {progress(floorPlans)}
            </p>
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

