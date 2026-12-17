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

/**
 * A `fetchCatalogueFacets` mock counting the categories and brands in that
 * same shelf, one per product, as the server counts cards.
 */
export function facetsFrom(fetchCatalogue: Mock) {
  return vi.fn(async (...args: unknown[]) => {
    const items = ((await fetchCatalogue(...args)) ?? []) as {
      id: string;
      category: string;
      categoryName?: string;
      brand: string;
      brandName?: string;
    }[];
    const count = (pick: (item: (typeof items)[number]) => [string, string]) => {
      const seen = new Map<string, { slug: string; name: string; ids: Set<string> }>();
      for (const item of items) {
        const [slug, name] = pick(item);
        const entry = seen.get(slug) ?? { slug, name, ids: new Set<string>() };
        entry.ids.add(item.id);
        seen.set(slug, entry);
      }
      return [...seen.values()].map(({ slug, name, ids }) => ({ slug, name, count: ids.size }));
    };
    return {
      categories: count((item) => [item.category, item.categoryName ?? item.category]),
      brands: count((item) => [item.brand, item.brandName ?? item.brand]),
    };
  });
}
