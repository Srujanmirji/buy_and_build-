/** How the photos sit (page 2): the cover alone, then a tall one beside two, then a small one beside a wide one, in turn. */

export interface MosaicRow {
  kind: 'cover' | 'trio' | 'pair' | 'wide';
  /** Places in the list, the Add tile counted as the last. */
  slots: number[];
}

const HOLDS = { cover: 1, trio: 3, pair: 2, wide: 1 } as const;

export function mosaicRows(slots: number): MosaicRow[] {
  const rows: MosaicRow[] = [];
  for (let next = 0; next < slots; ) {
    const left = slots - next;
    const isThreesTurn = rows.length % 2 === 1;
    const kind = next === 0 ? 'cover' : isThreesTurn && left >= HOLDS.trio ? 'trio' : left >= HOLDS.pair ? 'pair' : 'wide';
    rows.push({ kind, slots: Array.from({ length: HOLDS[kind] }, (_, offset) => next + offset) });
    next += HOLDS[kind];
  }
  return rows;
}
