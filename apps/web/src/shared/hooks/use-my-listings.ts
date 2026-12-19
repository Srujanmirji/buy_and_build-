import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { Listing } from '@buybuild/contracts/types';
import { fetchMyListingsPage } from '../api/listings.api';

/**
 * The signed-in account's own listings, a page of 100 at a time, newest first.
 *
 * The API used to stop at the newest 100 with no way to ask for more, so the
 * oldest listing — the one nearest expiry — could not be managed at all.
 */
export function useMyListings() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [total, setTotal] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  // How many are on screen, for the next offset and for a reload that keeps them.
  // Set before the new list can be seen: in a plain effect, "Show more" pressed
  // at once asked for the first page again, and nothing was added.
  const shownCount = useRef(0);
  useLayoutEffect(() => {
    shownCount.current = listings?.length ?? 0;
  }, [listings]);

  /** Reads again as many listings as are on screen (the first page at least). Throws for the caller to show. */
  const reload = useCallback(async () => {
    const wanted = Math.max(shownCount.current, 1);
    let items: Listing[] = [];
    let all: number;
    do {
      const page = await fetchMyListingsPage(items.length);
      items = [...items, ...page.items];
      all = page.total;
      if (page.items.length === 0) break;
    } while (items.length < Math.min(wanted, all));
    setListings(items);
    setTotal(all);
  }, []);

  const loadMore = useCallback(async () => {
    setIsLoadingMore(true);
    setMoreError('');
    try {
      const page = await fetchMyListingsPage(shownCount.current);
      // One posted meanwhile shifts the pages by one; never show a listing twice.
      setListings((current) => {
        const seen = new Set((current ?? []).map((listing) => listing.id));
        return [...(current ?? []), ...page.items.filter((listing) => !seen.has(listing.id))];
      });
      setTotal(page.total);
    } catch (cause) {
      setMoreError(cause instanceof Error ? cause.message : 'Could not load more listings.');
    } finally {
      setIsLoadingMore(false);
    }
  }, []);

  /** A deleted listing leaves the server's count too, so the next offset stays right. */
  const remove = useCallback((listingId: string) => {
    setListings((current) => current?.filter((listing) => listing.id !== listingId) ?? null);
    setTotal((current) => Math.max(0, current - 1));
  }, []);

  return {
    listings,
    setListings,
    total,
    hasMore: listings !== null && total > listings.length,
    isLoadingMore,
    moreError,
    reload,
    loadMore,
    remove,
  };
}
