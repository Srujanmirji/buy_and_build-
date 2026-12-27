import type { Listing } from '@buybuild/contracts/types';

/**
 * Paging for My listings. The API returns the owner's listings newest first, a
 * page at a time, with the total in X-Total-Count. Pure, so what is shown and
 * what is asked for next are tested without a phone.
 */

/** Rows per "Show more" on My listings. */
export const MY_LISTINGS_PAGE_SIZE = 25;

/** The API's largest page, used to read every listing when a screen needs them all (ownership, counts). */
export const MY_LISTINGS_WALK_SIZE = 100;

export interface ListingsPage {
  items: Listing[];
  /** Every listing the owner has, not just this page. */
  total: number;
}

/**
 * X-Total-Count as a count. Without a usable header (an API older than paging)
 * the total is what has been seen, so no "Show more" is offered for rows it
 * cannot page.
 */
export function totalCount(header: string | null, offset: number, received: number): number {
  const parsed = header === null || header.trim() === '' ? Number.NaN : Number(header);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : offset + received;
}

/** How many rows the pages hold in all, repeats included: the offset the next page starts from. */
function fetched(pages: readonly ListingsPage[]): number {
  return pages.reduce((sum, page) => sum + page.items.length, 0);
}

/**
 * The offset of the next page, or undefined when there is none. An empty page
 * ends it even if the total is stale, so a listing deleted meanwhile cannot
 * make "Show more" ask forever.
 */
export function nextOffset(pages: readonly ListingsPage[]): number | undefined {
  const last = pages[pages.length - 1];
  if (!last || last.items.length === 0) return undefined;
  const seen = fetched(pages);
  return seen < last.total ? seen : undefined;
}

/**
 * The pages as one list. A listing posted between two requests pushes the
 * newest page's last row onto the next page, so a row already shown is not
 * shown again.
 */
export function mergePages(pages: readonly ListingsPage[]): {
  items: Listing[];
  total: number;
  hasMore: boolean;
} {
  const seen = new Set<string>();
  const items: Listing[] = [];
  for (const page of pages) {
    for (const listing of page.items) {
      if (seen.has(listing.id)) continue;
      seen.add(listing.id);
      items.push(listing);
    }
  }
  const total = pages[pages.length - 1]?.total ?? 0;
  return { items, total, hasMore: nextOffset(pages) !== undefined };
}

/** Every listing, page by page: for ownership checks and counts that must see past the first page. */
export async function walkAll(
  fetchPage: (offset: number) => Promise<ListingsPage>,
): Promise<Listing[]> {
  const pages: ListingsPage[] = [];
  for (;;) {
    pages.push(await fetchPage(fetched(pages)));
    if (nextOffset(pages) === undefined) return mergePages(pages).items;
  }
}
