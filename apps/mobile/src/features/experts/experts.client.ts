import { zExpertSearchResult, zProfessionalDetail } from '@buybuild/contracts/schemas';
import type { ExpertSearchResult, ProfessionalDetail } from '@buybuild/contracts/types';
import { apiRequest, parsedList, parsedWith } from '@/lib/api';
import { expertQuery, type ExpertFilters } from './expertSearch';

/** Listed experts, newest first. The server sends no name or number of the person behind one. */
export function searchExperts(
  filters: ExpertFilters,
  offset: number,
  signal?: AbortSignal,
): Promise<ExpertSearchResult & { received: number }> {
  return apiRequest(
    `/v1/services/experts?${expertQuery(filters, offset)}`,
    parsedList(zExpertSearchResult),
    { anonymous: true, signal, fallbackError: 'Could not load experts.' },
  );
}

/** One professional's page. No phone number is in it. */
export function getProfessional(listingCode: string): Promise<ProfessionalDetail> {
  return apiRequest(
    `/v1/services/professionals/${encodeURIComponent(listingCode)}`,
    parsedWith(zProfessionalDetail),
    { anonymous: true, fallbackError: 'Could not load this expert.' },
  );
}
