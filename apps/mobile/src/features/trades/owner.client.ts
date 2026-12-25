import { zProviderInterestSummary } from '@buybuild/contracts/schemas';
import type { ProviderInterestSummary } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** What only the owner of a business may read or change. */

/** Counts, the work asked for and the area. Never who. */
export function getInterestSummary(listingCode: string): Promise<ProviderInterestSummary> {
  return apiRequest(
    `/v1/providers/mine/${encodeURIComponent(listingCode)}/interests`,
    parsedWith(zProviderInterestSummary),
    { fallbackError: 'Could not load interest.' },
  );
}
