import {
  zBlockedPeople,
  zBlockedPerson,
  zListingReportReceipt,
} from '@buybuild/contracts/schemas';
import type {
  BlockRequest,
  BlockedPeople,
  BlockedPerson,
  ListingReportReceipt,
  ReportListingRequest,
} from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** Blocks the person behind a lead or a listing (App Review 1.2). They are not told. */
export function blockUser(request: BlockRequest): Promise<BlockedPerson> {
  return apiRequest('/v1/blocks', parsedWith(zBlockedPerson), {
    method: 'POST',
    body: request,
    fallbackError: 'Could not block them. Try again.',
  });
}

/** 204, no body. */
export function unblockUser(blockId: string): Promise<void> {
  return apiRequest(`/v1/blocks/${encodeURIComponent(blockId)}`, () => undefined, {
    method: 'DELETE',
    fallbackError: 'Could not unblock them. Try again.',
  });
}

export function fetchBlockedPeople(): Promise<BlockedPeople> {
  return apiRequest('/v1/blocks', parsedWith(zBlockedPeople), {
    fallbackError: 'Could not load the people you blocked.',
  });
}

export function reportListing(listingCode: string, report: ReportListingRequest): Promise<ListingReportReceipt> {
  return apiRequest(`/v1/listings/${encodeURIComponent(listingCode)}/reports`, parsedWith(zListingReportReceipt), {
    method: 'POST',
    body: report,
    fallbackError: 'Could not send your report.',
  });
}
