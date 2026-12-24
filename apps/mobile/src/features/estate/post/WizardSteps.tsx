import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import type { DraftStep } from './draftFlow';
import type { PostAgainNotice } from './editFlow';
import type { FieldsProps } from './fields';
import type { PickedVideo } from './publishFlow';
import { AmenitiesStep, amenitiesLift } from './steps/AmenitiesStep';
import { BasicsFields, basicsLift } from './steps/BasicsStep';
import { DetailsStep, detailsLift } from './steps/DetailsStep';
import { LOCATION_LIFT, LocationFields } from './steps/LocationStep';
import { PHOTOS_LIFT, PhotosStep } from './steps/PhotosStep';
import { PRICING_LIFT, PricingStep } from './steps/PricingStep';
import { REVIEW_LIFT, ReviewStep } from './steps/ReviewStep';
import type { useDraftPhotos } from './useDraftPhotos';
import type { usePincodeLookup } from './usePincodeLookup';

/** The blue under each step's header words for its first card to reach up into: as far as that step pulls it. */
export function stepOverlap(step: DraftStep, draft: OwnerListingDraft, isEditing: boolean, isPostAgain: boolean): number {
  if (step === 'basics') return basicsLift(draft, isEditing, isPostAgain);
  if (step === 'details') return detailsLift(draft);
  if (step === 'photos') return PHOTOS_LIFT;
  if (step === 'amenities') return amenitiesLift(draft);
  if (step === 'location') return LOCATION_LIFT;
  return step === 'pricing' ? PRICING_LIFT : REVIEW_LIFT;
}

interface WizardStepsProps extends FieldsProps {
  step: DraftStep;
  isEditing: boolean;
  postAgain: PostAgainNotice | null;
  explainer: string;
  place: ReturnType<typeof usePincodeLookup>;
  photos: ReturnType<typeof useDraftPhotos>;
  video: PickedVideo | null;
  onVideo: (video: PickedVideo | null) => void;
  /** The review's way back to a step. */
  onEdit: (to: DraftStep) => void;
  /** Leaves the form, asking first when something would be lost. */
  onClose: () => void;
}

/** The step on screen. */
export function WizardSteps({ step, isEditing, postAgain, explainer, place, photos, video, onVideo, onEdit, onClose, ...fields }: WizardStepsProps) {
  if (step === 'basics') return <BasicsFields {...fields} isLocked={isEditing} postAgain={postAgain} explainer={explainer} />;
  if (step === 'location') {
    return <LocationFields {...fields} isLooking={place.isLooking} localities={place.localities} failure={place.failure} onRetry={place.onRetry} />;
  }
  if (step === 'details') return <DetailsStep {...fields} />;
  if (step === 'pricing') return <PricingStep {...fields} />;
  if (step === 'photos') return <PhotosStep {...fields} photos={photos} video={video} onVideo={onVideo} />;
  if (step === 'amenities') return <AmenitiesStep {...fields} />;
  return <ReviewStep {...fields} photos={photos.photos} token={photos.token} onEdit={onEdit} onClose={onClose} />;
}
