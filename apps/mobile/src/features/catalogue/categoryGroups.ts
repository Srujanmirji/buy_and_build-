import type { ShownCategory } from './categoryList.ts';

export interface CategoryCell {
  slug: string;
  /** As drawn, on a 412 wide phone. */
  height: number;
}

export type CategoryBlock =
  /** Columns side by side, each a stack. `flex` shares the width unevenly. */
  | { kind: 'columns'; columns: CategoryCell[][]; flex?: number[] }
  /** Up to three small tiles, the name under the picture. */
  | { kind: 'thirds'; slugs: string[] }
  /** The full width: an icon, the name, an arrow. */
  | { kind: 'row'; slug: string };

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
      { kind: 'columns', columns: [[cell('cement', 288)], [cell('steel', 150), cell('walling', 126)]] },
      { kind: 'thirds', slugs: ['aggregates', 'concrete', 'roofing'] },
    ],
  },
  {
    title: 'Finishes',
    blocks: [
      { kind: 'thirds', slugs: ['tiles', 'paints', 'plywood'] },
      { kind: 'columns', columns: [[cell('doors_windows', 212)]] },
      { kind: 'columns', columns: [[cell('modular_kitchen', 236)], [cell('kitchen_bath', 236)]], flex: [1.15, 1] },
    ],
  },
  {
    title: 'Electrical and fittings',
    blocks: [
      {
        kind: 'columns',
        columns: [
          [cell('electrical', 184), cell('cctv_networking', 136)],
          [cell('plumbing', 136), cell('fans_appliances', 184)],
        ],
      },
      { kind: 'columns', columns: [[cell('hardware', 132)], [cell('tools', 132)]] },
    ],
  },
  {
    title: 'Protection',
    blocks: [
      { kind: 'columns', columns: [[cell('adhesives', 168)], [cell('safety', 168)]] },
      { kind: 'row', slug: 'waterproofing' },
    ],
  },
];

const slugsIn = (block: CategoryBlock): string[] =>
  block.kind === 'columns' ? block.columns.flat().map((each) => each.slug) : block.kind === 'thirds' ? block.slugs : [block.slug];

/** A block with only what is listed, or null when that is nothing. */
function listedPart(block: CategoryBlock, has: (slug: string) => boolean): CategoryBlock | null {
  if (!slugsIn(block).some(has)) return null;
  if (block.kind === 'thirds') return { ...block, slugs: block.slugs.filter(has) };
  if (block.kind === 'row') return block;
  const kept = block.columns.map((column, index) => ({ cells: column.filter((each) => has(each.slug)), flex: block.flex?.[index] }));
  const full = kept.filter((column) => column.cells.length > 0);
  return {
    kind: 'columns',
    columns: full.map((column) => column.cells),
    ...(block.flex ? { flex: full.map((column) => column.flex ?? 1) } : {}),
  };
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
  return [...groups, { title: 'More materials', blocks: added.map(({ slug }) => ({ kind: 'row' as const, slug })) }];
}
