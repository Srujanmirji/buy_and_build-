import { zPublicProvider } from '@buybuild/contracts/schemas';
import type { ListProviderRequest, PublicProvider } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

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
