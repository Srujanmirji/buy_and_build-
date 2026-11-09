import { useEffect, useState } from 'react';
import type { PublicListing } from '@buybuild/contracts/types';
import { fetchPublicListing } from '../api/listings-search.api';
import { RECENTLY_VIEWED, useBrowserList } from '../lib/browser-lists';

export interface RecentListings {
  /** Still on the market, newest view first. */
  listings: PublicListing[];
  /** This browser has viewed nothing, or nothing it viewed is still kept. */
  hasHistory: boolean;
  isLoading: boolean;
  /** Every listing failed to load: the network, not the listings. */
  hasFailed: boolean;
}

/**
 * The listings this browser opened most recently, loaded fresh so a price
 * change or a sale shows. One taken down or no longer available drops out.
 */
export function useRecentListings(limit: number = RECENTLY_VIEWED.max): RecentListings {
  const codes = useBrowserList<string>(RECENTLY_VIEWED.key);
  const codesKey = codes.slice(0, limit).join(',');
  const [loaded, setLoaded] = useState<{ key: string; listings: PublicListing[]; hasFailed: boolean } | null>(null);

  useEffect(() => {
    if (!codesKey) return;
    let isCurrent = true;
    Promise.all(
      codesKey.split(',').map((code) =>
        fetchPublicListing(code).then(
          (listing) => ({ listing, ok: true }),
          () => ({ listing: null, ok: false }),
        ),
      ),
    ).then((results) => {
      if (!isCurrent) return;
      setLoaded({
        key: codesKey,
        listings: results
          .map((result) => result.listing)
          .filter((listing): listing is PublicListing => listing !== null && listing.isAvailable),
        hasFailed: results.every((result) => !result.ok),
      });
    });
    return () => {
      isCurrent = false;
    };
  }, [codesKey]);

  const isFresh = loaded !== null && loaded.key === codesKey;
  return {
    listings: codesKey && isFresh ? loaded.listings : [],
    hasHistory: codesKey !== '',
    isLoading: codesKey !== '' && !isFresh,
    hasFailed: codesKey !== '' && isFresh && loaded.hasFailed,
  };
}
