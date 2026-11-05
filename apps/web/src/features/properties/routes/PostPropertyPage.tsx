import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { submitListing, uploadListingPhoto, uploadListingVideo, type StreamedMedia } from '../../../shared/api/listings.api';
import { MarketplaceIcon, type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { toListingRequest } from '../../../shared/lib/listing-request';
import { useSession } from '../../../shared/stores/session.store';
import '../post-property.css';
import { BasicsStep } from '../components/post/BasicsStep';
import { DetailsStep } from '../components/post/DetailsStep';
import { PhotosStep, type PickedPhoto } from '../components/post/PhotosStep';
import { AmenitiesStep } from '../components/post/AmenitiesStep';
import { LocationStep } from '../components/post/LocationStep';
import { PostDone } from '../components/post/PostDone';
import { PostPreview } from '../components/post/PostPreview';
import {
  EMPTY_DRAFT,
  POST_STEPS,
  clearDraft,
  loadDraft,
  saveDraft,
  stepErrors,
  toFields,
  type OwnerListingDraft,
  type PostStep,
  propertyScore,
} from '../post-property';

export const meta: MetaFunction = () => [
  { title: 'Post your property for free — Buy N Build' },
  {
    name: 'description',
    content:
      'List your flat, house, shop or plot for rent or sale. Free, and live as soon as you post.',
  },
];

/** Each step's icon and the line under its title. Presentation only. */
const STEP_LOOK: Record<PostStep, { icon: MarketplaceIconName; lead: string }> = {
  basics: { icon: 'home', lead: 'Rent it out or sell it, and what kind of property it is.' },
  location: { icon: 'pin', lead: 'Buyers search by area. Your exact address is never shown.' },
  details: { icon: 'sliders', lead: 'The details buyers compare first.' },
  photos: { icon: 'camera', lead: 'Clear photos and a plain title get far more enquiries.' },
  amenities: { icon: 'star', lead: 'What comes with it, and your terms.' },
};

const STEP_TITLES: Record<PostStep, string> = {
  basics: 'What are you listing?',
  location: 'Where is it?',
  details: 'Property profile',
  photos: 'Photos and a title',
  amenities: 'Amenities and rules',
};

type Submission =
  | { state: 'editing' }
  | { state: 'sending'; message: string }
  | { state: 'failed'; message: string }
  | { state: 'done'; listing: Listing; failed: PickedPhoto[]; failedMedia: FailedMedia; isRetrying: boolean };

/** A video or voice-over that did not go up with the listing, kept to try again. */
type FailedMedia = { media: StreamedMedia; file: File }[];

/**
 * An owner posting their own property — the page every "Post Property"
 * button leads to.
 *
 * It used to lead to the materials-seller application, which never reached a
 * listing form at all. Five short steps instead: what, where, the details that
 * kind of property has, photos and a title, then amenities and rules. Signing in happens over
 * the page after the first step, so the first thing asked is the property,
 * not the person.
 */
export function PostPropertyPage() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState<OwnerListingDraft>(EMPTY_DRAFT);
  const [isRestored, setIsRestored] = useState(false);
  const [canSave, setCanSave] = useState(true);
  const [showErrors, setShowErrors] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [voiceOver, setVoiceOver] = useState<File | null>(null);
  const [photoProblem, setPhotoProblem] = useState('');
  const [submission, setSubmission] = useState<Submission>({ state: 'editing' });
  const heading = useRef<HTMLHeadingElement>(null);

  const requested = params.get('step');
  const step: PostStep = POST_STEPS.includes(requested as PostStep)
    ? (requested as PostStep)
    : 'basics';
  const stepIndex = POST_STEPS.indexOf(step);
  const errors = showErrors ? stepErrors(step, draft) : {};

  const update = useCallback((patch: Partial<OwnerListingDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  }, []);

  // Restored after the page has rendered: the server has no saved draft, and
  // reading one during the first render would make the two disagree.
  useEffect(() => {
    setDraft(loadDraft());
    setIsRestored(true);
  }, []);

  useEffect(() => {
    if (isRestored && submission.state !== 'done') setCanSave(saveDraft(draft));
  }, [draft, isRestored, submission.state]);

  // A step reached by URL with an earlier one unfinished goes back to that one.
  // Not on being signed out: right after a server render the session reads
  // as empty for a moment, and that is not a reason to throw away a step.
  useEffect(() => {
    if (!isRestored) return;
    const unfinished = POST_STEPS.slice(0, stepIndex).find(
      (earlier) => Object.keys(stepErrors(earlier, draft)).length > 0,
    );
    if (unfinished) setParams({ step: unfinished }, { replace: true });
  }, [draft, isRestored, setParams, stepIndex]);

  // Previews hold memory until released, so let them go when the page closes.
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url)), []);

  const goTo = (next: PostStep) => {
    setShowErrors(false);
    setParams(next === 'basics' ? {} : { step: next });
    // The new step's heading, so a screen reader starts at the top of it.
    requestAnimationFrame(() => heading.current?.focus());
  };

  const focusFirstError = () =>
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('[aria-invalid="true"] input, input[aria-invalid="true"]')
        ?.focus(),
    );

  const next = () => {
    if (Object.keys(stepErrors(step, draft)).length > 0) {
      setShowErrors(true);
      focusFirstError();
      return;
    }
    // Asked after the first step, and again wherever someone arrives signed out.
    if (!session) {
      setIsSigningIn(true);
      return;
    }
    if (step === 'amenities') {
      void publish();
      return;
    }
    goTo(POST_STEPS[stepIndex + 1]!);
  };

  const upload = async (listing: Listing, queue: PickedPhoto[]) => {
    const failed: PickedPhoto[] = [];
    for (const [index, photo] of queue.entries()) {
      setSubmission({
        state: 'sending',
        message: `Uploading photo ${index + 1} of ${queue.length}…`,
      });
      // One at a time: the first to arrive becomes the cover, so the order
      // the owner chose is the order the server keeps.
      await uploadListingPhoto(listing.id, photo.file).catch(() => failed.push(photo));
    }
    return failed;
  };

  const uploadMedia = async (listing: Listing, queue: FailedMedia) => {
    const failed: FailedMedia = [];
    for (const item of queue) {
      const noun = item.media === 'video' ? 'video' : 'voice-over';
      setSubmission({ state: 'sending', message: `Uploading the ${noun}…` });
      await uploadListingVideo(listing.id, item.file, () => undefined, item.media).catch(() => failed.push(item));
    }
    return failed;
  };

  const publish = async () => {
    setSubmission({ state: 'sending', message: 'Posting your listing…' });
    let listing: Listing;
    try {
      listing = await submitListing(toListingRequest(toFields(draft)));
    } catch (cause) {
      setSubmission({
        state: 'failed',
        message: cause instanceof Error ? cause.message : 'Could not post your listing. Try again.',
      });
      return;
    }

    // Live from here on: nothing below may send it a second time.
    clearDraft();
    const failed = await upload(listing, photos);
    const media: FailedMedia = [
      ...(video ? [{ media: 'video' as const, file: video }] : []),
      ...(voiceOver ? [{ media: 'voice-over' as const, file: voiceOver }] : []),
    ];
    const failedMedia = await uploadMedia(listing, media);
    setSubmission({ state: 'done', listing, failed, failedMedia, isRetrying: false });
  };

  const retryPhotos = async () => {
    if (submission.state !== 'done') return;
    const { listing, failed, failedMedia } = submission;
    setSubmission({ ...submission, isRetrying: true });
    const stillFailed: PickedPhoto[] = [];
    for (const photo of failed) {
      await uploadListingPhoto(listing.id, photo.file).catch(() => stillFailed.push(photo));
    }
    const stillFailedMedia: FailedMedia = [];
    for (const item of failedMedia) {
      await uploadListingVideo(listing.id, item.file, () => undefined, item.media).catch(() =>
        stillFailedMedia.push(item),
      );
    }
    setSubmission({ state: 'done', listing, failed: stillFailed, failedMedia: stillFailedMedia, isRetrying: false });
  };

  if (submission.state === 'done') {
    return (
      <div className="property-container property-post">
        <PostDone
          listing={submission.listing}
          uploadedPhotos={photos.length - submission.failed.length}
          failed={submission.failed}
          failedMedia={submission.failedMedia.map((item) => item.media)}
          isRetrying={submission.isRetrying}
          onRetry={() => void retryPhotos()}
        />
      </div>
    );
  }

  const isSending = submission.state === 'sending';

  return (
    <div className="property-container property-post">
      <header className="property-post-header">
        <p className="property-post-eyebrow">Post your property · Free</p>
      </header>

      <div className="property-post-layout">
        <ol className="property-post-steps" aria-label="Steps">
          {POST_STEPS.map((name, index) => (
            <li
              key={name}
              aria-current={index === stepIndex ? 'step' : undefined}
              data-done={index < stepIndex}
            >
              <span aria-hidden="true">{index < stepIndex ? <MarketplaceIcon name="check" className="h-3.5 w-3.5" /> : index + 1}</span>
              <span className="property-post-step-name">{STEP_TITLES[name]}</span>
              {index < stepIndex ? (
                <button
                  type="button"
                  className="property-post-textlink"
                  disabled={isSending}
                  onClick={() => goTo(name)}
                >
                  Edit<span className="sr-only"> {STEP_TITLES[name]}</span>
                </button>
              ) : null}
            </li>
          ))}
        </ol>

        <form
          className="property-post-card"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!isSending) next();
          }}
        >
          <div className="property-post-card-head">
            <span className="property-post-card-icon" aria-hidden="true">
              <MarketplaceIcon name={STEP_LOOK[step].icon} className="h-6 w-6" />
            </span>
            <div>
              <h1 ref={heading} tabIndex={-1}>
                <span className="property-post-step-count">
                  Step {stepIndex + 1} of {POST_STEPS.length}
                </span>
                {STEP_TITLES[step]}
              </h1>
              <p className="property-post-lead">{STEP_LOOK[step].lead}</p>
            </div>
          </div>

          {step === 'basics' ? <BasicsStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'location' ? <LocationStep draft={draft} errors={errors} update={update} /> : null}
          {step === 'details' ? (
            <DetailsStep draft={draft} errors={errors} update={update} />
          ) : null}
          {step === 'photos' ? (
            <PhotosStep
              draft={draft}
              errors={errors}
              update={update}
              photos={photos}
              onPhotosChange={setPhotos}
              photoProblem={photoProblem}
              onPhotoProblem={setPhotoProblem}
              video={video}
              voiceOver={voiceOver}
              onVideo={setVideo}
              onVoiceOver={setVoiceOver}
            />
          ) : null}
          {step === 'amenities' ? (
            <AmenitiesStep draft={draft} errors={errors} update={update} />
          ) : null}

          {submission.state === 'failed' ? (
            <p className="property-post-error property-post-submit-error" role="alert">
              {submission.message}
            </p>
          ) : null}

          <div className="property-post-actions">
            {stepIndex > 0 ? (
              <button
                type="button"
                className="property-outline-button"
                disabled={isSending}
                onClick={() => goTo(POST_STEPS[stepIndex - 1]!)}
              >
                <MarketplaceIcon name="arrow" className="property-post-back-arrow h-4 w-4" />
                Back
              </button>
            ) : null}
            <button
              type="submit"
              className="property-primary-button"
              disabled={isSending}
              aria-disabled={isSending}
            >
              {isSending ? submission.message : step === 'amenities' ? 'Post listing' : 'Continue'}
              {isSending ? null : <MarketplaceIcon name="arrow" className="h-4 w-4" />}
            </button>
          </div>

          <p className="property-post-hint" role="status">
            {isSending
              ? ''
              : canSave
                ? 'Saved on this device as you go. Photos are not kept until you post.'
                : 'This browser is not saving your answers. Finish in one go, or allow site storage.'}
          </p>
        </form>

        <div className="property-post-side">
          <div className="property-post-score">
            <label htmlFor="post-score">
              <strong>Property score</strong>
              <span className="property-post-score-value">{propertyScore(draft)}%</span>
              <span>More detail, more enquiries.</span>
            </label>
            <progress id="post-score" value={propertyScore(draft)} max={100} />
          </div>
          <PostPreview
            draft={draft}
            photoCount={photos.length}
            coverUrl={photos[0]?.url ?? null}
            showCardOnPhone={step === 'photos' || step === 'amenities'}
          />
        </div>
      </div>

      <p className="property-post-aside">
        Agent, builder or developer? <Link to="/agent">Post from the agent portal</Link> instead.
      </p>

      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => setIsSigningIn(false)}
        title="Sign in to post your property"
        onSignedIn={() => {
          setIsSigningIn(false);
          // Carry on with what they pressed: the next step, or posting.
          if (step === 'amenities') void publish();
          else goTo(POST_STEPS[stepIndex + 1]!);
        }}
      />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PostPropertyPage;
export { RouteErrorBoundary as ErrorBoundary };
