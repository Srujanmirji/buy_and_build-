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
}

/** Small print keeps at least this size. */
const SMALLEST = 12;

/** The same text styles at another scale, letter spacing included. */
export function scaleType<T extends Readonly<Record<string, TypeStyle>>>(styles: T, scale: number): T {
  const scaled = Object.entries(styles).map(([name, style]) => {
    const by = Math.max(scale, Math.min(1, SMALLEST / style.fontSize));
    const sized = { ...style, fontSize: style.fontSize * by, lineHeight: style.lineHeight * by };
    return [name, style.letterSpacing === undefined ? sized : { ...sized, letterSpacing: style.letterSpacing * by }];
  });
  return Object.fromEntries(scaled) as T;
}
