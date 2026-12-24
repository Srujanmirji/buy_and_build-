/** What a number field keeps from what was typed or pasted: digits, and one point where parts are allowed. */
export function cleanNumber(text: string, hasDecimals: boolean): string {
  const [whole = '', ...rest] = text.replace(hasDecimals ? /[^\d.]/g : /\D/g, '').split('.');
  return rest.length > 0 ? `${whole}.${rest.join('')}` : whole;
}

/** 18500000 as 1,85,00,000. A part after the point is left as typed. */
export function groupIndian(value: string): string {
  const [whole = '', ...rest] = value.split('.');
  return [whole.replace(/\B(?=(\d{2})*\d{3}$)/g, ','), ...rest].join('.');
}

const LARGEST = 48;
const SMALLEST = 20;
/** Widths in Manrope 700 as parts of the text size, a little generous, less the display style's tight spacing. */
const DIGIT = 0.6;
const MARK = 0.28;

/**
 * The size that keeps a large number on one line. Android's text input cannot
 * shrink its own text, so it is worked out from the characters.
 */
export function fitNumberSize(text: string, width: number, fontScale: number): number {
  const marks = text.replace(/[^,.]/g, '').length;
  const ems = (text.length - marks) * DIGIT + marks * MARK;
  if (ems === 0) return LARGEST;
  return Math.max(SMALLEST, Math.min(LARGEST, Math.floor(width / (ems * fontScale))));
}
