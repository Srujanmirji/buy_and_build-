/** Below this many dp of width for each step of text size, a half-width column breaks its words. */
const ROOM_PER_SCALE = 295;
/** Past this many, the month's pieces are a few dp wide each and read as noise. */
const MAX_PIECES = 12;

/** True when things drawn side by side have to stack: large text, or a narrow phone with enlarged text. */
export function isCramped(width: number, fontScale: number): boolean {
  return width / fontScale < ROOM_PER_SCALE;
}

export function hasPieces(quota: number): boolean {
  return quota <= MAX_PIECES;
}
