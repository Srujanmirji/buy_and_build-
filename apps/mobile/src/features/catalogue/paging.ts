import type { Sku } from '@buybuild/contracts/types';
import { atPincode, choiceQuery, type ShelfChoices } from './materialFilters.ts';

/** Offers one request may name: the server refuses more (MAX_LISTED in orders.service.ts). */
const MAX_NAMED = 50;

/**
 * Products per request: the most the server gives. One product is several rows
 * when several sellers stock it, and its sizes share a card, so a page of 24
 * often added one card or none.
 */
export const PAGE_SIZE = 100;

export interface ShelfFilters {
  pincode: string | null;
  q: string;
  category: string | null;
  /** Material search's filters and order. Left out where a shelf has neither. */
  choices?: ShelfChoices;
}

export interface SkuPage {
  rows: Sku[];
  /** Products matching the filters, not only the ones on this page. */
  total: number;
  /** Cards those products make, a product with sizes counted once. */
  cards?: number;
}

/**
 * The query string for one page of the shelf. It always carries a limit:
 * without one the server picks its own page size, and paging here would skip rows.
 */
export function shelfQuery({ pincode, q, category, choices }: ShelfFilters, offset: number): string {
  const params = [`limit=${PAGE_SIZE}`, `offset=${offset}`];
  const words = q.trim();
  if (pincode) params.push(`pincode=${encodeURIComponent(pincode)}`);
  if (words) params.push(`q=${encodeURIComponent(words)}`);
  if (category) params.push(`category=${encodeURIComponent(category)}`);
  if (choices) params.push(...choiceQuery(atPincode(choices, pincode)));
  return params.join('&');
}

/**
 * The query strings that fetch a basket's own offers: none for an empty basket,
 * and more than one when it holds more offers than a request may name.
 */
export function basketQueries(pincode: string | null, offerIds: readonly string[]): string[] {
  const where = pincode ? `&pincode=${encodeURIComponent(pincode)}` : '';
  return Array.from(
    { length: Math.ceil(offerIds.length / MAX_NAMED) },
    (_, index) =>
      `offerIds=${offerIds.slice(index * MAX_NAMED, (index + 1) * MAX_NAMED).join(',')}${where}`,
  );
}

/**
 * Which offers to have prices for, given those already asked for. A basket that
 * only shrank keeps the same list: checkout takes out each seller's lines as
 * their order is placed, and a new request then could fail or blank the rest.
 */
export function offersToAsk(
  asked: readonly string[],
  wanted: readonly string[],
): readonly string[] {
  if (wanted.length === 0) return asked.length === 0 ? asked : wanted;
  return wanted.every((offerId) => asked.includes(offerId)) ? asked : wanted;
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
