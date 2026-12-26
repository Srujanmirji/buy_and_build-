import type { ShownCategory } from './categoryList.ts';

export interface CategoryCell {
  slug: string;
  /** As drawn, on a 412 wide phone. */
  height: number;
}

export type CategoryBlock =
  /** Columns side by side, each a stack of pictures. */
  | { kind: 'columns'; columns: CategoryCell[][] }
  /** Icon cards sharing one row. */
  | { kind: 'icons'; slugs: string[] }
  /** One white card of rows: an icon, the name, an arrow. */
  | { kind: 'rows'; slugs: string[] };

export interface CategoryGroup {
  title: string;
  blocks: CategoryBlock[];
}

const cell = (slug: string, height: number): CategoryCell => ({ slug, height });

/** The API gives categories no group, so the drawn ones are here. */
const DRAWN: readonly CategoryGroup[] = [
  {
    title: 'Building work',
    blocks: [
      { kind: 'columns', columns: [[cell('cement', 220)], [cell('steel', 105), cell('aggregates', 105)]] },
      { kind: 'columns', columns: [[cell('concrete', 122)], [cell('walling', 122)]] },
      { kind: 'rows', slugs: ['roofing'] },
    ],
  },
  {
    title: 'Finishes',
    blocks: [
      { kind: 'icons', slugs: ['tiles', 'paints', 'plywood'] },
      { kind: 'columns', columns: [[cell('kitchen_bath', 130)], [cell('modular_kitchen', 130)]] },
      { kind: 'rows', slugs: ['doors_windows'] },
    ],
  },
  {
    title: 'Electrical and fittings',
    blocks: [
      { kind: 'icons', slugs: ['electrical', 'plumbing'] },
      { kind: 'icons', slugs: ['fans_appliances', 'cctv_networking'] },
      { kind: 'icons', slugs: ['hardware', 'tools'] },
    ],
  },
  { title: 'Protection', blocks: [{ kind: 'rows', slugs: ['waterproofing', 'safety', 'adhesives'] }] },
];

const slugsIn = (block: CategoryBlock): string[] => (block.kind === 'columns' ? block.columns.flat().map((each) => each.slug) : block.slugs);

/** A block with only what is listed, or null when that is nothing. */
function listedPart(block: CategoryBlock, has: (slug: string) => boolean): CategoryBlock | null {
  if (!slugsIn(block).some(has)) return null;
  if (block.kind !== 'columns') return { ...block, slugs: block.slugs.filter(has) };
  return { kind: 'columns', columns: block.columns.map((column) => column.filter((each) => has(each.slug))).filter((column) => column.length > 0) };
}

/** The Categories page: the drawn groups holding what the API lists, then anything staff added since. */
export function categoryGroups(listed: readonly ShownCategory[]): CategoryGroup[] {
  const has = (slug: string) => listed.some((each) => each.slug === slug);
  const groups = DRAWN.map(({ title, blocks }) => ({
    title,
    blocks: blocks.map((block) => listedPart(block, has)).filter((block) => block !== null),
  })).filter((group) => group.blocks.length > 0);
  const known = new Set(DRAWN.flatMap((group) => group.blocks.flatMap(slugsIn)));
  const added = listed.filter((each) => !known.has(each.slug));
  if (added.length === 0) return groups;
  return [...groups, { title: 'More materials', blocks: [{ kind: 'rows', slugs: added.map(({ slug }) => slug) }] }];
}
