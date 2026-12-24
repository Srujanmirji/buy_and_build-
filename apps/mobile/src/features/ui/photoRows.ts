export interface PhotoRow {
  /** On the design's 412 wide frame. */
  height: number;
  tiles: { index: number; share: number }[];
}

/** The Photos page's rows, repeated: one large photo, then two pairs leaning opposite ways. */
const PATTERN = [
  { height: 400, shares: [412] },
  { height: 320, shares: [236, 172] },
  { height: 300, shares: [172, 236] },
] as const;

/** Places `count` photos in rows, in order. A photo left alone on the last row takes the full width. */
export function galleryRows(count: number): PhotoRow[] {
  const rows: PhotoRow[] = [];
  let next = 0;
  while (next < count) {
    const { height, shares } = PATTERN[rows.length % PATTERN.length] ?? PATTERN[0];
    const start = next;
    const tiles = shares.slice(0, count - start).map((share, offset) => ({ index: start + offset, share }));
    rows.push({ height, tiles });
    next += tiles.length;
  }
  return rows;
}
