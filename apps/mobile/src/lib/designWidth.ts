/** The design is drawn 412 wide. */
const DESIGN_WIDTH = 412;

/** A phone draws the same words a touch wider than the design's browser did. */
const WIDER_LETTERS = 0.985;

/**
 * How much smaller than drawn a phone's text and side margins are, so lines
 * break where the design breaks them. Never larger, and never under 90%: past
 * that small print stops being readable, and a line may wrap instead.
 */
export function designScale(screenWidth: number): number {
  if (screenWidth >= DESIGN_WIDTH) return 1;
  return Math.max(0.9, (screenWidth / DESIGN_WIDTH) * WIDER_LETTERS);
}

interface TypeStyle {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly letterSpacing?: number;
  /** Room for the tails of g and y below a tight line, and the margin that takes it back. */
  readonly paddingBottom?: number;
  readonly marginBottom?: number;
}

/** Small print keeps at least this size. */
const SMALLEST = 12;

/** Keeps a whole pixel whole through 32-bit floats, and is too small for Yoga to count as a fraction. */
const FLOAT_SLACK = 0.00002;

/**
 * A size as a whole number of the screen's pixels, rounded up. On Android a text's
 * height is rounded up and its padding down, so 13.75 pixels of padding leaves the
 * two a pixel apart, and TextView then draws nothing in the padding at all.
 */
export function wholePixels(size: number, pixelRatio: number): number {
  return (Math.ceil(size * pixelRatio - 0.001) + FLOAT_SLACK) / pixelRatio;
}

/** The same text styles at another scale, letter spacing included. The room under a line fits the screen's pixels. */
export function scaleType<T extends Readonly<Record<string, TypeStyle>>>(styles: T, scale: number, pixelRatio = 1): T {
  const scaled = Object.entries(styles).map(([name, style]) => {
    const by = Math.max(scale, Math.min(1, SMALLEST / style.fontSize));
    const { letterSpacing, paddingBottom, marginBottom } = style;
    return [
      name,
      {
        ...style,
        fontSize: style.fontSize * by,
        lineHeight: style.lineHeight * by,
        ...(letterSpacing !== undefined && { letterSpacing: letterSpacing * by }),
        ...(paddingBottom !== undefined && { paddingBottom: wholePixels(paddingBottom, pixelRatio) }),
        ...(marginBottom !== undefined && { marginBottom: -wholePixels(-marginBottom, pixelRatio) }),
      },
    ];
  });
  return Object.fromEntries(scaled) as T;
}
