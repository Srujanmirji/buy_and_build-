import { useEffect, useState } from 'react';
import { fetchMyListings } from '../../shared/api/listings.api';
import { useSession } from '../../shared/stores/session.store';

/**
 * Whether the signed-in viewer posted this listing.
 *
 * The public listing never says who posted it, so this asks the viewer's own
 * listings instead: the answer stays in their browser. Signed out, or if the
 * check fails, it is false and the page offers contact as it always has.
 */
export function useIsOwnListing(listingCode: string): boolean {
  const session = useSession();
  const [isOwn, setIsOwn] = useState(false);

  useEffect(() => {
    setIsOwn(false);
    if (!session) return;
    let cancelled = false;
    fetchMyListings()
      .then((mine) => {
        if (!cancelled) setIsOwn(mine.some((listing) => listing.listingCode === listingCode));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [session, listingCode]);

  return isOwn;
}
