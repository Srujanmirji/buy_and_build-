import { zListing } from '@buybuild/contracts/schemas';
import type { Listing, SubmitListingRequest } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/**
 * Posts a property listing.
 *
 * It goes live the moment the server accepts it — sellers do not wait on a
 * queue — and an admin queue lists everything live-but-unreviewed so a bad
 * listing can be taken down. That is the website's behaviour too; the app is
 * not a softer door into the same table.
 */
export function submitListing(request: SubmitListingRequest): Promise<Listing> {
  return apiRequest('/v1/listings', parsedWith(zListing), {
    method: 'POST',
    body: request,
    fallbackError: 'Could not post your listing.',
  });
}
