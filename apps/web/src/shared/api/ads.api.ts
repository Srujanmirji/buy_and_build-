import type { AdPlacement, PlacementAd } from '@buybuild/contracts/types';
import { zPlacementAdResponse } from '@buybuild/contracts/schemas';
import { apiFetch } from './api-origin';

/**
 * The ad live in one placement, or null.
 *
 * Every failure is null too: an ad that cannot be loaded is a slot that shows
 * nothing, never an error on a page someone came to for a property.
 */
export async function fetchPlacementAd(
  placement: AdPlacement,
  city: string | null,
  signal?: AbortSignal,
): Promise<PlacementAd | null> {
  const query = new URLSearchParams({ placement, ...(city ? { city } : {}) });
  try {
    const response = await apiFetch(`/v1/ads?${query}`, { signal });
    if (!response.ok) return null;
    const parsed = zPlacementAdResponse.safeParse(await response.json());
    return parsed.success ? (parsed.data.ad ?? null) : null;
  } catch {
    return null;
  }
}

/** Counts one showing. `keepalive` lets it finish if the visitor navigates straight away. */
export function recordAdImpression(adId: string): void {
  // eslint-disable-next-line no-restricted-globals -- a keepalive beacon that nobody waits for
  void fetch(`/v1/ads/${encodeURIComponent(adId)}/impressions`, {
    method: 'POST',
    keepalive: true,
  }).catch(() => {
    // A lost count is not worth telling a visitor about.
  });
}
