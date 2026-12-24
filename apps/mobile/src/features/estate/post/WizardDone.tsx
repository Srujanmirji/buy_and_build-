import { useRef, useState, type RefObject } from 'react';
import { AccessibilityInfo, type Text } from 'react-native';
import type { Listing } from '@buybuild/contracts/types';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { postedHealth } from '@buybuild/utils/listing-form/post-health';
import { EditDone } from './EditDone';
import { PostDone } from './PostDone';
import { sendVideo, type FailedVideo } from './publishFlow';
import type { QueuedPhoto } from './photoQueue';
import { API } from './wizardData';

/** How the form ended: the listing now posted, or an edit saved. A picked video may still have to go up. */
export type Outcome = { failedVideo: FailedVideo | null } & (
  | { kind: 'posted'; listing: Listing }
  | { kind: 'edited'; notice: string; badge: string | null }
);

interface WizardDoneProps {
  outcome: Outcome;
  draft: OwnerListingDraft;
  photos: readonly QueuedPhoto[];
  token: string | null;
  headingRef: RefObject<Text | null>;
}

/** After the last step. The listing is live (or waiting) already, so only a video that did not go up is sent again. */
export function WizardDone({ outcome, draft, photos, token, headingRef }: WizardDoneProps) {
  const [failedVideo, setFailedVideo] = useState(outcome.failedVideo);
  const [isRetrying, setRetrying] = useState(false);
  const inFlight = useRef(false);

  const retry = async () => {
    if (!failedVideo || inFlight.current) return;
    inFlight.current = true;
    setRetrying(true);
    const still = await sendVideo(outcome.kind === 'posted' ? outcome.listing.id : draft.serverId, failedVideo.video, API);
    inFlight.current = false;
    setFailedVideo(still);
    setRetrying(false);
    AccessibilityInfo.announceForAccessibility(still ? 'The video did not upload.' : 'The video is on your listing.');
  };

  const video = {
    isVideoFailed: failedVideo !== null,
    videoRefusal: failedVideo?.refusal,
    isRetrying,
    onRetry: () => void retry(),
  };

  if (outcome.kind === 'posted') {
    // Counted live: photos sent again to a replaced draft may still be going up.
    const uploaded = photos.filter((photo) => photo.status === 'uploaded').length;
    return <PostDone listing={outcome.listing} health={postedHealth(draft, uploaded)} {...video} />;
  }
  return <EditDone headingRef={headingRef} notice={outcome.notice} badge={outcome.badge} draft={draft} photos={photos} token={token} {...video} />;
}
