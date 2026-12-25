/** Past this text size a third of a row breaks a word such as "bathroom" in the middle. */
const THIRDS_MAX_SCALE = 1.15;
/** Under this width there is no room for any growth at all. */
export const NARROW_WIDTH = 340;

/** How many tiles share a row: what was asked for, or two when three would break words. */
export function iconTileColumns(asked: 2 | 3, width: number, fontScale: number): 2 | 3 {
  const most = width < NARROW_WIDTH ? 1 : THIRDS_MAX_SCALE;
  return asked === 3 && fontScale > most ? 2 : asked;
}
