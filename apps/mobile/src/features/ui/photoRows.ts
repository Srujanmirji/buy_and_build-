export interface GalleryTile {
  /** The photo's place in the list, from 0. */
  index: number;
  /** On the design's 372 wide content. */
  height: number;
}

export interface GalleryLayout {
  /** Full width, above the columns. */
  wide: GalleryTile[];
  columns: [GalleryTile[], GalleryTile[]];
}

const LEAD = 340;
/** The two columns' heights in turn, so their edges never line up. */
const STAGGER = [
  [176, 264],
  [236, 204],
] as const;

/** Places `count` photos for the Photos page: one large, then two columns filled left, right, left. */
export function galleryLayout(count: number): GalleryLayout {
  const wide: GalleryTile[] = [];
  const columns: [GalleryTile[], GalleryTile[]] = [[], []];
  for (let index = 0; index < count; index += 1) {
    // Alone beside nothing, the second photo would leave half the page empty.
    if (index === 0 || count === 2) {
      wide.push({ index, height: LEAD });
      continue;
    }
    const side = (index - 1) % 2 === 0 ? 0 : 1;
    const turn = columns[side].length % 2 === 0 ? 0 : 1;
    columns[side].push({ index, height: STAGGER[side][turn] });
  }
  return { wide, columns };
}
