import {
  zDistrictAreas,
  zOwnProvider,
  zProfessionalDetail,
  zProviderSearchResult,
  zPublicProvider,
} from '@buybuild/contracts/schemas';
import type {
  ListProviderRequest,
  OwnProvider,
  ProfessionalDetail,
  ProviderSearchResult,
  ProviderStatusChange,
  PublicProvider,
  UpdateProviderRequest,
} from '@buybuild/contracts/types';
import { apiRequest, parsedList, parsedWith } from '@/lib/api';
import { providerSearchPath, type ProviderFilter } from './providerSearch';
import { parseMyBusinesses } from './myBusinesses';

/**
 * Lists a business in the trade directory.
 *
 * One business per person per trade — a second in the same category comes
 * back as `PROVIDER_ALREADY_LISTED` with the existing code. Being listed is
 * not being verified: the rating, the verified flag and the listing code are
 * the server's, and nothing sent from here can touch them.
 */
export function listProvider(request: ListProviderRequest): Promise<PublicProvider> {
  return apiRequest('/v1/providers', parsedWith(zPublicProvider), {
    method: 'POST',
    body: request,
    fallbackError: 'Could not list your business.',
  });
}

export const PROVIDER_ALREADY_LISTED = 'PROVIDER_ALREADY_LISTED';

export type Trade = PublicProvider['category'];

/**
 * Published providers, for anybody. The server sends only the stranger-safe
 * fields — never the owner's name or phone number, which is what a contact
 * reveal is for — so nothing on the browse screens can leak a contact.

 */
export function searchProviders(
  filter: ProviderFilter,
  offset = 0,
  signal?: AbortSignal,
): Promise<ProviderSearchResult> {
  return apiRequest(providerSearchPath(filter, offset), parsedList(zProviderSearchResult), {
    anonymous: true,
    signal,
    fallbackError: 'Could not load services.',
  });
}

/** The named areas of one district, nearest to the point first when one is sent. */
export async function listDistrictAreas(
  district: string,
  latitude: number | null,
  longitude: number | null,
): Promise<string[]> {
  const query = new URLSearchParams({ district });
  if (latitude !== null && longitude !== null) {
    query.set('lat', String(latitude));
    query.set('lng', String(longitude));
  }
  const { areas } = await apiRequest(`/v1/geo/areas?${query.toString()}`, parsedWith(zDistrictAreas), {
    anonymous: true,
    fallbackError: 'Could not load the areas.',
  });
  return areas;
}

export function getPublicProvider(listingCode: string): Promise<PublicProvider> {
  return apiRequest(
    `/v1/providers/${encodeURIComponent(listingCode)}`,
    parsedWith(zPublicProvider),
    { anonymous: true, fallbackError: 'Could not load this business.' },
  );
}

/** What the app shows of a business's full profile; the parse drops the rest. */
const zBusinessProfile = zProfessionalDetail.pick({
  portfolio: true,
  profile: true,
  offerings: true,
});

/** A business's past work, languages, qualifications and services, as it typed them. Public. */
export function getBusinessProfile(
  listingCode: string,
): Promise<Pick<ProfessionalDetail, 'portfolio' | 'profile' | 'offerings'>> {
  return apiRequest(
    `/v1/services/professionals/${encodeURIComponent(listingCode)}`,
    parsedWith(zBusinessProfile),
    { anonymous: true, fallbackError: 'Could not load their work.' },
  );
}

/** Businesses this account has listed, with their status and our team's reason. */
export function listMyProviders(): Promise<OwnProvider[]> {
  return apiRequest('/v1/providers/mine', parseMyBusinesses, {
    fallbackError: 'Could not load your businesses.',
  });
}

/** Changes one of this account's businesses. Its trade and status stay as they are. */
export function updateBusiness(listingCode: string, changes: UpdateProviderRequest): Promise<OwnProvider> {
  return apiRequest(`/v1/providers/mine/${encodeURIComponent(listingCode)}`, parsedWith(zOwnProvider), {
    method: 'PATCH',
    body: changes,
    fallbackError: 'Could not save your business.',
  });
}

/** Pause, resume, unlist or send back for review one of this account's businesses. A 409 says why not. */
export function changeBusinessStatus(
  listingCode: string,
  action: ProviderStatusChange['action'],
): Promise<OwnProvider> {
  return apiRequest(
    `/v1/providers/mine/${encodeURIComponent(listingCode)}/status`,
    parsedWith(zOwnProvider),
    { method: 'PATCH', body: { action }, fallbackError: 'Could not change your business.' },
  );
}
