import { describe, expect, it } from 'vitest';
import { byDemand, MATERIAL_CATEGORIES } from '../categories';

describe('category order', () => {
  it('starts with what a building needs first', () => {
    expect(MATERIAL_CATEGORIES.slice(0, 5).map(({ slug }) => slug)).toEqual([
      'cement',
      'steel',
      'aggregates',
      'walling',
      'plumbing',
    ]);
    expect(new Set(MATERIAL_CATEGORIES.map(({ slug }) => slug)).size).toBe(MATERIAL_CATEGORIES.length);
  });

  it('puts the filter list in the same order, with a category it does not know last', () => {
    const fromServer = ['tools', 'solar', 'paints', 'steel', 'cement'].map((slug) => ({ slug }));
    expect(byDemand(fromServer).map(({ slug }) => slug)).toEqual(['cement', 'steel', 'paints', 'tools', 'solar']);
    // The server's own list is not reordered.
    expect(fromServer[0]?.slug).toBe('tools');
  });
});
