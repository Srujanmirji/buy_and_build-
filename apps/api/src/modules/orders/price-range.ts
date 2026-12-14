import type { PriceRange } from '@buybuild/contracts/types';

/**
 * What a buyer is shown instead of a seller's exact price.
 *
 * Buyers enquire rather than buy for now, so a page quoting one seller's
 * exact figure would be a promise nobody made. Instead every price becomes a
 * rounded band:
 *
 * - Several prices: lowest to highest, the low end rounded down and the high
 *   end rounded up.
 * - One price (or several the same): 5% either side, rounded the same way, so
 *   a lone seller's figure is never shown exactly.
 *
 * Rounding is to a step that suits the size of the number — ₹1 under ₹100,
 * ₹10 under ₹1,000, ₹100 under ₹10,000 — so "₹360 – ₹400" and "₹2,300 –
 * ₹2,600" read as ranges, not as suspiciously exact figures.
 *
 * Everything is integer paise, in and out. Callers pass prices with GST
 * (`withGst`): every materials price a buyer sees includes it, so a range
 * without it would read lower than what the seller will quote.
 */
const SPREAD_BP = 500;
const BASIS_POINTS = 10_000;
const RUPEE = 100;

/** A price with its GST, rounded to the paisa as an order line bills it. */
export function withGst(paise: number, gstRateBp: number): number {
  return paise + Math.round((paise * gstRateBp) / BASIS_POINTS);
}

/** The rounding step for a price: one significant step below its size, never under ₹1. */
function stepFor(paise: number): number {
  const rupees = Math.max(paise / RUPEE, 1);
  const step = 10 ** (Math.floor(Math.log10(rupees)) - 1);
  return Math.max(step, 1) * RUPEE;
}

export function priceRange(prices: readonly number[]): PriceRange | null {
  const known = prices.filter((price) => Number.isFinite(price) && price > 0);
  if (known.length === 0) return null;

  let low = Math.min(...known);
  let high = Math.max(...known);
  if (low === high) {
    low = Math.floor((low * (BASIS_POINTS - SPREAD_BP)) / BASIS_POINTS);
    high = Math.ceil((high * (BASIS_POINTS + SPREAD_BP)) / BASIS_POINTS);
  }

  const step = stepFor(low);
  const lowPaise = Math.max(Math.floor(low / step) * step, step);
  const highPaise = Math.max(Math.ceil(high / step) * step, lowPaise + step);
  return { lowPaise, highPaise };
}
