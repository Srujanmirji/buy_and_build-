/** Where the plan stands on the 412 by 480 frame, and how large it may be. */
const SIDE = { x: 32, y: 128, maxWidth: 144, minWidth: 96, maxHeight: 216 };
/** Still holds the area and "square feet". */
const MIN_HEIGHT = 88;

/** The plot's rectangle, width over height as `ratio`, standing on the road. Only extreme shapes are bent to fit. */
export function plotBox(ratio: number) {
  const width = Math.min(SIDE.maxWidth, Math.max(SIDE.minWidth, SIDE.maxHeight * ratio));
  const height = Math.min(SIDE.maxHeight, Math.max(MIN_HEIGHT, width / ratio));
  return { width, height, x: SIDE.x, y: SIDE.y + SIDE.maxHeight - height };
}
