/**
 * Rules on a listing that the post form and the API both ask, so they agree.
 */

/** ₹1 crore a month, in paise: the highest rent, of a place or of one PG bed. */
export const MAX_RENT_PAISE = 1_000_000_000;
/** ₹1,000 crore, in paise: the highest asking price of a sale. */
export const MAX_SALE_PRICE_PAISE = 1_000_000_000_000;

export const RENT_TOO_HIGH = 'Enter a monthly rent of up to ₹1 crore.';
export const SALE_PRICE_TOO_HIGH = 'Enter an asking price of up to ₹1,000 crore.';

/**
 * Pictures, skin tones, flags and keycaps. Letters of every script, their joiners, digits
 * and punctuation are not among them, and ©, ® and ™ are let through.
 */
const EMOJI = /(?![©®™])[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\u20E3]/u;

/** Why an area or locality is refused, or null. */
export function areaProblem(text: string): string | null {
  return EMOJI.test(text) ? 'Remove the emoji from the area name.' : null;
}
