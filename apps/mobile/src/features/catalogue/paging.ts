import type { Sku } from '@buybuild/contracts/types';

/** Products per request. One product is several rows when several sellers stock it. */
export const PAGE_SIZE = 24;

export interface ShelfFilters {
  pincode: string | null;
  q: string;
  category: string | null;
}

export interface SkuPage {
  rows: Sku[];
  /** Products matching the filters, not only the ones on this page. */
  total: number;
}

/**
 * The query string for one page of the shelf. It always carries a limit:
 * without one the server sends the whole catalogue, tens of thousands of rows.
 */
export function shelfQuery({ pincode, q, category }: ShelfFilters, offset: number): string {
  const params = [`limit=${PAGE_SIZE}`, `offset=${offset}`];
  const words = q.trim();
  if (pincode) params.push(`pincode=${encodeURIComponent(pincode)}`);
  if (words) params.push(`q=${encodeURIComponent(words)}`);
  if (category) params.push(`category=${encodeURIComponent(category)}`);
  return params.join('&');
}

/** Where the next page starts, or undefined at the end. The server pages by product, not by row. */
export function nextOffset(last: SkuPage, offset: number): number | undefined {
  const next = offset + PAGE_SIZE;
  return last.rows.length > 0 && next < last.total ? next : undefined;
}

/**
 * Every loaded page as one list of rows. A product added between two requests
 * pushes the rest down, so a later page can repeat one: the first copy is kept,
 * or its sellers would be counted twice.
 */
export function shelfRows(pages: readonly SkuPage[]): Sku[] {
  const seen = new Set<string>();
  return pages.flatMap(({ rows }) => {
    const fresh = rows.filter((row) => !seen.has(row.id));
    for (const row of fresh) seen.add(row.id);
    return fresh;
  });
}
