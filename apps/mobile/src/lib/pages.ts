/**
 * Loaded pages as one list, and where the next page starts.
 *
 * Something published between two pages pushes the rest down by one, so the
 * next page can begin with one already shown. It is dropped here rather than
 * listed twice. `nextOffset` counts what the server has handed out, not what is
 * shown, so a dropped repeat, or an entry this app could not read, never makes the next page start too early; null
 * means everything has been loaded, or the last page brought nothing new.
 */
export function mergePages<T extends { listingCode: string }>(
  pages: readonly { items: readonly T[]; total: number; received?: number }[],
): { items: T[]; total: number; nextOffset: number | null } {
  const seen = new Set<string>();
  const fresh = pages.map((page) =>
    page.items.filter((item) => !seen.has(item.listingCode) && seen.add(item.listingCode)),
  );
  const items = fresh.flat();
  const fetched = pages.reduce((sum, page) => sum + (page.received ?? page.items.length), 0);
  const total = pages.at(-1)?.total ?? 0;

  return {
    items,
    total,
    // A last page with nothing new means the list shrank under us, or the
    // server has stopped at its offset cap and sent a page again: stop rather
    // than loop.
    nextOffset: (fresh.at(-1)?.length ?? 0) > 0 && fetched < total ? fetched : null,
  };
}
