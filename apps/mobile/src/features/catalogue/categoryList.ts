/**
 * The categories as the design names and orders them, keyed by the slugs the
 * catalogue already uses. The API decides which exist; one staff add later
 * follows at the end under its own name.
 *
 * shortcut: a staff rename of one of these does not reach the app; read
 * `name` from the API again once its names are the short ones.
 */
interface DrawnCategory {
  slug: string;
  name: string;
  /** Shorter still, on a chip. */
  chip?: string;
  /** "About this cement". Left out where the name does not read as one thing. */
  noun?: string;
}

const DRAWN: readonly DrawnCategory[] = [
  { slug: 'cement', name: 'Cement', noun: 'cement' },
  { slug: 'steel', name: 'Steel and metal', chip: 'Steel', noun: 'steel' },
  { slug: 'walling', name: 'Bricks and blocks' },
  { slug: 'tiles', name: 'Tiles', noun: 'tile' },
  { slug: 'aggregates', name: 'Sand and aggregates' },
  { slug: 'concrete', name: 'Concrete', noun: 'concrete' },
  { slug: 'roofing', name: 'Roofing' },
  { slug: 'doors_windows', name: 'Doors and windows' },
  { slug: 'electrical', name: 'Electrical' },
  { slug: 'plumbing', name: 'Plumbing' },
  { slug: 'waterproofing', name: 'Waterproofing' },
  { slug: 'adhesives', name: 'Adhesives' },
  { slug: 'hardware', name: 'Hardware and fittings' },
  { slug: 'tools', name: 'Tools' },
  { slug: 'modular_kitchen', name: 'Kitchens and wardrobes' },
  { slug: 'paints', name: 'Paint' },
  { slug: 'plywood', name: 'Wood' },
  { slug: 'kitchen_bath', name: 'Kitchen and bath' },
  { slug: 'fans_appliances', name: 'Fans and appliances' },
  { slug: 'cctv_networking', name: 'CCTV and networking' },
  { slug: 'safety', name: 'Safety wear' },
];

/** The chips on Material search until the server says which categories have a match. */
const DRAWN_CHIPS = ['cement', 'steel', 'tiles'];
/** The picture tiles on the Materials home, in their order. */
const HOME_TILES = ['cement', 'steel', 'aggregates', 'concrete', 'plumbing', 'electrical', 'walling', 'tiles', 'paints'];
/** The chips while browsing a category, under their full names. */
const BROWSE_CHIPS = ['cement', 'steel', 'tiles', 'paints'];

export interface ShownCategory {
  slug: string;
  name: string;
}

const drawn = (slug: string) => DRAWN.find((each) => each.slug === slug);

const pick = (all: readonly ShownCategory[], slugs: readonly string[]) =>
  slugs.flatMap((slug) => all.filter((each) => each.slug === slug));

/** What the API lists, in the design's order and words. */
export function orderCategories(listed: readonly ShownCategory[]): ShownCategory[] {
  return [
    ...DRAWN.filter(({ slug }) => listed.some((each) => each.slug === slug)).map(({ slug, name }) => ({ slug, name })),
    ...listed.filter(({ slug }) => !drawn(slug)).map(({ slug, name }) => ({ slug, name })),
  ];
}

const withChosen = (drawnSlugs: readonly string[], chosen: string | null) =>
  chosen === null || drawnSlugs.includes(chosen) ? drawnSlugs : [...drawnSlugs, chosen];

/** The chips while browsing: the drawn four, then the chosen category when it is another one. */
export function browseChips(listed: readonly ShownCategory[], chosen: string | null): ShownCategory[] {
  return pick(orderCategories(listed), withChosen(BROWSE_CHIPS, chosen));
}

/**
 * The filter chips on Material search: every category with a match for the
 * words, and the chosen one even with none. Until the counts are `found`, or
 * without them, the drawn three, then the chosen category when it is another one.
 */
export function searchChips(
  listed: readonly ShownCategory[],
  chosen: string | null,
  found?: readonly (ShownCategory & { count: number })[],
): ShownCategory[] {
  if (found) {
    return orderCategories(found.filter(({ slug, count }) => count > 0 || slug === chosen)).map(chipCategory);
  }
  return pick(orderCategories(listed), withChosen(DRAWN_CHIPS, chosen)).map(chipCategory);
}

/** A category under its chip name: "Steel". */
export function chipCategory({ slug, name }: ShownCategory): ShownCategory {
  const known = drawn(slug);
  return { slug, name: known?.chip ?? known?.name ?? name };
}

export function homeTiles(listed: readonly ShownCategory[]): ShownCategory[] {
  return pick(orderCategories(listed), HOME_TILES);
}

/** "About this cement", or "About this product" where the category is not one thing. */
export function aboutTitle(category: string): string {
  return `About this ${drawn(category)?.noun ?? 'product'}`;
}
