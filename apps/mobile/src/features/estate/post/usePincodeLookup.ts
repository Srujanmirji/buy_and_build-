import { useEffect, useState } from 'react';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { ApiError } from '@/lib/api';
import { lookupPincode } from '../estate.client';
import { isFullPincode } from './draftFlow';

/** What the server said about one pincode: its areas, or why it could not say. */
interface Lookup {
  pincode: string;
  localities: readonly string[];
  failure: string;
  /** The server could not be reached, so asking again may work; an unknown pincode stays unknown. */
  canRetry: boolean;
}

const NO_LOCALITIES: readonly string[] = [];

/**
 * City and state come from the pincode, so the city is spelled the way buyers
 * search it. Asked only while the location step shows.
 */
export function usePincodeLookup(pincode: string, isAsking: boolean, update: (patch: Partial<OwnerListingDraft>) => void) {
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isAsking || !isFullPincode(pincode)) return;
    let isCurrent = true;
    lookupPincode(pincode)
      .then((place) => {
        if (!isCurrent) return;
        update({ city: place.district, state: place.state });
        setLookup({ pincode, localities: place.localities, failure: '', canRetry: false });
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        update({ city: '', state: '' });
        const isUnknown = cause instanceof ApiError && cause.status >= 400 && cause.status < 500;
        setLookup({
          pincode,
          localities: NO_LOCALITIES,
          failure: cause instanceof Error ? cause.message : 'Could not check that pincode.',
          canRetry: !isUnknown,
        });
      });
    return () => {
      isCurrent = false;
    };
  }, [pincode, isAsking, update, attempt]);

  // An answer for this pincode, or none yet while it is being looked up.
  const answer = lookup?.pincode === pincode ? lookup : null;
  return {
    isLooking: isFullPincode(pincode) && answer === null,
    localities: answer?.localities ?? NO_LOCALITIES,
    failure: answer?.failure ?? '',
    onRetry: answer?.canRetry ? () => setAttempt((count) => count + 1) : undefined,
  };
}
