import { useEffect, useRef, useState } from 'react';
import { router, useSegments } from 'expo-router';
import type { Listing } from '@buybuild/contracts/types';
import { useBlockedGate } from '@/features/account/BlockedSheet';
import { ownListPath } from '@/features/navigation/sections';
import type { SheetChoice } from './ListingActionsSheet';
import type { ListingAction } from './myListings';
import { pageOf } from './myListingParts';
import { ownListingHref } from './ownListingCard';
import { usePostAgain } from './post/usePostAgain';
import { useListingAction } from './useListings';

/** The sheet slides away before another page is pushed; `Sheet` does not say when it has gone. */
const SHEET_GONE_MS = 320;

/** The sheets, the actions and what went wrong: the same whatever the card looks like. */
export function useCardActions(listing: Listing) {
  const postAgain = usePostAgain();
  const gate = useBlockedGate();
  const segments = useSegments();
  const [isManaging, setManaging] = useState(false);
  const [isDeleting, setDeleting] = useState(false);
  const action = useListingAction(() => {
    setDeleting(false);
    setManaging(false);
  });
  // The listing as it was when an action began, so the open sheet does not change under the finger.
  const [before, setBefore] = useState<Listing | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);

  // While an action runs the card still shows the old listing, and reset() would forget it is running.
  const openSheet = () => {
    if (action.isPending) return;
    action.reset();
    setBefore(null);
    setManaging(true);
  };
  const askDelete = () => {
    if (action.isPending || gate.stop()) return;
    action.reset();
    setDeleting(true);
  };
  const run = (chosen: ListingAction) => {
    if (action.isPending) return;
    setBefore(listing);
    action.mutate(
      { listingId: listing.id, action: chosen },
      // A refusal means the screen was stale: show the listing as it is now.
      { onError: () => setBefore(null) },
    );
  };
  // One page at a time: the tiles can still be tapped while the sheet slides away.
  const leave = (go: () => void) => {
    if (leaving.current !== undefined) return;
    if (!isManaging) return go();
    setManaging(false);
    leaving.current = setTimeout(() => {
      leaving.current = undefined;
      go();
    }, SHEET_GONE_MS);
  };
  const perform = (chosen: SheetChoice) => {
    if (chosen === 'view') return leave(() => pageOf(listing)?.());
    if (chosen === 'leads') {
      return leave(() =>
        router.push({
          pathname: ownListPath(segments, '/sell/leads'),
          params: { listing: listing.listingCode },
        }),
      );
    }
    // Everything else writes. The notice waits for the manage sheet to go.
    if (gate.stop()) return setManaging(false);
    if (chosen === 'continue' || chosen === 'edit') {
      return leave(() => router.push(ownListingHref(listing.id, listing.status)));
    }
    // The review step holds the proof of ownership.
    if (chosen === 'papers') {
      return leave(() => router.push(ownListingHref(listing.id, listing.status, 'review')));
    }
    if (chosen === 'post_again') return postAgain.mutate(listing);
    if (chosen === 'delete') return askDelete();
    run(chosen);
  };

  return {
    perform,
    blockedSheet: gate.sheet,
    openSheet,
    askDelete,
    isBusy: action.isPending || postAgain.isPending,
    /** The choice being carried out, for its tile's spinner. */
    busyChoice: postAgain.isPending
      ? ('post_again' as const)
      : action.isPending
        ? action.variables.action
        : null,
    /** What the sheet draws from. */
    sheetListing: before ?? listing,
    isManaging,
    isDeleting,
    closeSheet: () => setManaging(false),
    closeDelete: () => setDeleting(false),
    remove: () => run('delete'),
    error: action.error?.message,
    postAgainError: postAgain.error?.message,
  };
}
