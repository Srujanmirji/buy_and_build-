import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';

export const BOARD_PAGE_SIZE = 20;
/** The API refuses an offset past this. */
const MAX_OFFSET = 10_000;

export interface BoardFilters {
  city: string;
  intent: '' | 'buy' | 'rent';
  propertyType: string;
}

export const NO_BOARD_FILTERS: BoardFilters = { city: '', intent: '', propertyType: '' };

export function hasBoardFilters(filters: BoardFilters): boolean {
  return filters.city.trim() !== '' || filters.intent !== '' || filters.propertyType !== '';
}

/** The query string for one page; empty filters are left out. */
export function boardQuery(filters: BoardFilters, offset: number): string {
  const query = new URLSearchParams();
  const city = filters.city.trim();
  if (city) query.set('city', city);
  if (filters.intent) query.set('intent', filters.intent);
  if (filters.propertyType) query.set('propertyType', filters.propertyType);
  query.set('limit', String(BOARD_PAGE_SIZE));
  if (offset > 0) query.set('offset', String(offset));
  return `?${query.toString()}`;
}

/**
 * The loaded pages as one list. A requirement posted between two pages pushes
 * the rest down, so the next page can begin with one already shown: it is
 * dropped, not listed twice. `nextOffset` counts what the server handed out;
 * null means all is loaded or the server returned an empty page. A page of
 * only repeats still advances the offset by what was handed out, so paging goes on.
 */
export function mergeBoardPages(pages: readonly { items: readonly BuyerRequirementForSeller[]; total: number; received?: number }[]): {
  items: BuyerRequirementForSeller[];
  total: number;
  nextOffset: number | null;
} {
  const seen = new Set<string>();
  const fresh = pages.map((page) => page.items.filter((item) => !seen.has(item.id) && seen.add(item.id)));
  const fetched = pages.reduce((sum, page) => sum + (page.received ?? page.items.length), 0);
  const total = pages.at(-1)?.total ?? 0;
  const hasMore = (pages.at(-1)?.items.length ?? 0) > 0 && fetched < total && fetched <= MAX_OFFSET;
  return { items: fresh.flat(), total, nextOffset: hasMore ? fetched : null };
}

/**
 * Requirements this session has responded to, laid over the loaded list: the
 * card turns to "answered", with the number only if the API returned one.
 */
export function applyAnswered(
  items: readonly BuyerRequirementForSeller[],
  answered: Readonly<Record<string, string | null>>,
): BuyerRequirementForSeller[] {
  return items.map((item) => (item.id in answered ? { ...item, hasResponded: true, buyerPhone: answered[item.id] ?? null } : item));
}
