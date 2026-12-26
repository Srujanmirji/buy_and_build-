/** Where the plan stands on its 320 by 250 drawing, and how large it may be. The sides' lengths go around it. */
export const PLOT_FRAME = { width: 320, height: 250 };
const SPACE = { maxWidth: 176, minWidth: 116, maxHeight: 194 };
/** Still holds the area and "sq ft". */
const MIN_HEIGHT = 72;

/** The plot's rectangle, width over height as `ratio`, in the middle of the drawing. Only extreme shapes are bent to fit. */
export function plotBox(ratio: number) {
  const width = Math.min(SPACE.maxWidth, Math.max(SPACE.minWidth, SPACE.maxHeight * ratio));
  const height = Math.min(SPACE.maxHeight, Math.max(MIN_HEIGHT, width / ratio));
  return { width, height, x: (PLOT_FRAME.width - width) / 2, y: (PLOT_FRAME.height - height) / 2 };
}
