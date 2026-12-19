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
      subcategory?: string | null;
      subcategoryName?: string | null;
      productType?: string | null;
      productTypeName?: string | null;
      sellerId?: string | null;
      sellerName?: string | null;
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
    const withSub = items.filter((item) => item.subcategory);
    return {
      categories: count((item) => [item.category, item.categoryName ?? item.category]).map((category) => {
        const inside = withSub.filter((item) => item.category === category.slug);
        const subs = new Map<string, { slug: string; name: string; ids: Set<string> }>();
        for (const item of inside) {
          const slug = item.subcategory as string;
          const entry = subs.get(slug) ?? { slug, name: item.subcategoryName ?? slug, ids: new Set<string>() };
          entry.ids.add(item.id);
          subs.set(slug, entry);
        }
        const typesIn = (subcategory: string) => {
          const types = new Map<string, { slug: string; name: string; ids: Set<string> }>();
          for (const item of inside) {
            if (item.subcategory !== subcategory || !item.productType) continue;
            const entry = types.get(item.productType) ?? {
              slug: item.productType,
              name: item.productTypeName ?? item.productType,
              ids: new Set<string>(),
            };
            entry.ids.add(item.id);
            types.set(item.productType, entry);
          }
          return [...types.values()].map(({ slug, name, ids }) => ({ slug, name, count: ids.size }));
        };
        return {
          ...category,
          subcategories: [...subs.values()].map(({ slug, name, ids }) => ({
            slug,
            name,
            count: ids.size,
            subcategories: typesIn(slug),
          })),
        };
      }),
      brands: count((item) => [item.brand, item.brandName ?? item.brand]),
      // The sellers of the offers, as the server lists who serves the pincode.
      sellers: (() => {
        const seen = new Map<string, { id: string; name: string; ids: Set<string> }>();
        for (const item of items) {
          if (!item.sellerId) continue;
          const entry = seen.get(item.sellerId) ?? { id: item.sellerId, name: item.sellerName ?? '', ids: new Set<string>() };
          entry.ids.add(item.id);
          seen.set(item.sellerId, entry);
        }
        return [...seen.values()].map(({ id, name, ids }) => ({ id, name, count: ids.size }));
      })(),
    };
  });
}
