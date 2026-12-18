import { router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Listing } from '@buybuild/contracts/types';
import { deleteListing, getOwnListing, startListingDraft, updateListing } from '../estate.client';
import { startPostAgain, type PostAgainApi } from './editFlow';

const API: PostAgainApi = { getOwn: getOwnListing, start: startListingDraft, update: updateListing, remove: deleteListing };

/**
 * Post again: a new draft from a taken-down or archived listing, opened in the
 * wizard with a note saying where it came from. The old listing is untouched.
 */
export function usePostAgain() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (listing: Pick<Listing, 'id' | 'listingCode' | 'reviewerFeedback'>) => ({
      draftId: await startPostAgain(listing.id, API),
      listing,
    }),
    onSuccess: ({ draftId, listing }) => {
      void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      const reason = encodeURIComponent(listing.reviewerFeedback ?? '');
      router.push(`/sell/property?draft=${draftId}&again=${encodeURIComponent(listing.listingCode)}&reason=${reason}`);
    },
  });
}
