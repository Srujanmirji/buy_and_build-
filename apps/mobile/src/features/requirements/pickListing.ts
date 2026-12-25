import type { Listing } from '@buybuild/contracts/types';

/** Choosing one of your own listings to send with an answer to a buyer. */

/** Live ones only: the API refuses any other with LISTING_NOT_YOURS. */
export function liveListings<T extends Pick<Listing, 'status'>>(listings: readonly T[]): T[] {
  return listings.filter((listing) => listing.status === 'published');
}

export function pickedListing<T extends Pick<Listing, 'status' | 'listingCode'>>(
  listings: readonly T[],
  code: string | null,
): T | undefined {
  return liveListings(listings).find((listing) => listing.listingCode === code);
}
