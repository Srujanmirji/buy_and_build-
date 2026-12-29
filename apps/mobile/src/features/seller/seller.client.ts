import {
  zSellerApplicationStatus,
  zSellerEnquiry,
  zSellerEnquiryPage,
} from '@buybuild/contracts/schemas';
import type { SellerEnquiry, SellerEnquiryPage } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';
import type { EnquiryStatus } from './enquiries';

/** The account's shop application, or null. It carries no phone number. */
export function fetchMyShop() {
  return apiRequest(
    '/v1/seller/applications/mine',
    parsedWith(zSellerApplicationStatus.nullable()),
    { fallbackError: 'Could not check your shop.' },
  );
}

/** A buyer's number is here because they sent the enquiry to be called on it. Only this seller's own. */
export function fetchEnquiries(
  status: EnquiryStatus | null,
  page: number,
  signal?: AbortSignal,
): Promise<SellerEnquiryPage> {
  const filter = status ? `&status=${status}` : '';
  return apiRequest(`/v1/seller/enquiries?page=${page}${filter}`, parsedWith(zSellerEnquiryPage), {
    fallbackError: 'Could not load your enquiries.',
    signal,
  });
}

export function setEnquiryStatus(enquiryId: string, status: EnquiryStatus): Promise<SellerEnquiry> {
  return apiRequest(
    `/v1/seller/enquiries/${encodeURIComponent(enquiryId)}/status`,
    parsedWith(zSellerEnquiry),
    { method: 'POST', body: { status }, fallbackError: 'Could not update this enquiry.' },
  );
}
