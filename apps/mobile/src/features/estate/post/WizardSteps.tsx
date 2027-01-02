import type { DraftStep } from './draftFlow';
import type { PostAgainNotice } from './editFlow';
import type { FieldsProps } from './fields';
import type { PickedVideo } from './publishFlow';
import { AmenitiesStep } from './steps/AmenitiesStep';
import { BasicsFields } from './steps/BasicsStep';
import { DetailsStep } from './steps/DetailsStep';
import { LocationFields } from './steps/LocationStep';
import { PhotosStep } from './steps/PhotosStep';
import { PricingStep } from './steps/PricingStep';
import { sourceOf } from './steps/photos/photoSource';
import { ReviewStep } from './steps/ReviewStep';
import type { useDraftPhotos } from './useDraftPhotos';
import type { usePincodeLookup } from './usePincodeLookup';
import type { ReferralCode } from './useReferralCode';

interface WizardStepsProps extends FieldsProps {
  step: DraftStep;
  /** Step 6's second page. */
  isRules: boolean;
  /** Back to step 6's first page. */
  onAmenities: () => void;
  isEditing: boolean;
  postAgain: PostAgainNotice | null;
  explainer: string;
  referral: ReferralCode;
  place: ReturnType<typeof usePincodeLookup>;
  photos: ReturnType<typeof useDraftPhotos>;
  video: PickedVideo | null;
  onVideo: (video: PickedVideo | null) => void;
  /** The way back to an earlier step: the review's Edit links, and "Change rents". */
  onEdit: (to: DraftStep) => void;
  /** Leaves the form, asking first when something would be lost. */
  onClose: () => void;
}

/** The step on screen. */
export function WizardSteps({ step, isRules, onAmenities, isEditing, postAgain, explainer, referral, place, photos, video, onVideo, onEdit, onClose, ...fields }: WizardStepsProps) {
  if (step === 'basics') return <BasicsFields {...fields} isLocked={isEditing} postAgain={postAgain} explainer={explainer} referral={referral} />;
  if (step === 'location') {
    const cover = photos.photos.find((photo) => photo.status === 'uploaded');
    return (
      <LocationFields
        {...fields}
        isLooking={place.isLooking}
        localities={place.localities}
        failure={place.failure}
        onRetry={place.onRetry}
        cover={cover ? sourceOf(cover, photos.token) : null}
      />
    );
  }
  if (step === 'details') return <DetailsStep {...fields} />;
  if (step === 'pricing') return <PricingStep {...fields} onEdit={onEdit} />;
  if (step === 'photos') return <PhotosStep {...fields} photos={photos} video={video} onVideo={onVideo} />;
  if (step === 'amenities') return <AmenitiesStep {...fields} isRules={isRules} onAmenities={onAmenities} />;
  return <ReviewStep {...fields} photos={photos.photos} token={photos.token} onEdit={onEdit} onClose={onClose} />;
}
