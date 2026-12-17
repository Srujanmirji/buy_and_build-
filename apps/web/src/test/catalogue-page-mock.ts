import { vi } from 'vitest';
import type { Mock } from 'vitest';

/**
 * A `fetchCataloguePage` mock that serves whatever a test set on its
 * `fetchCatalogue` mock, as one page holding every product.
 *
 * Tests here fix one shelf and check what the screen does with it; the
 * filtering and paging are the server's, and tested there.
 */
export function pagedFrom(fetchCatalogue: Mock) {
  return vi.fn(async (...args: unknown[]) => {
    const items = ((await fetchCatalogue(...args)) ?? []) as { id: string; group?: { id: string } | null }[];
    const total = new Set(items.map((item) => item.id)).size;
    // As the server counts cards: every option of a product with options once.
    const cardTotal = new Set(items.map((item) => item.group?.id ?? item.id)).size;
    return { items, total, cardTotal };
  });
}
