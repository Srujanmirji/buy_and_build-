import { formatINR } from '@buybuild/utils/formatters';
import {
  affordability,
  loanToValue,
  monthlyEmiPaise,
  ratePerSqftRupees,
} from '@buybuild/utils/loan';

/** What the calculator pages make of what was typed. Money in and out is integer paise. */

/** Digits a money field takes: under ₹1,000 crore, far inside exact whole numbers. */
export const MAX_AMOUNT_DIGITS = 10;
/** Past these no home loan is offered, and a long enough tenure works out to "not a number". */
const MAX_RATE = 36;
const MAX_YEARS = 40;

/** A `price` from the address, in paise. Anyone can write a link, so only a whole positive amount counts. */
export function paiseParam(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{1,13}$/.test(value)) return null;
  return Number(value) || null;
}

/** Rupee digits from a money field, as paise. */
export const typedPaise = (digits: string): number => Number(digits) * 100;

function within(text: string, max: number): number | null {
  const value = Number(text);
  return text !== '' && value >= 0 && value <= max ? value : null;
}

export const typedRate = (text: string): number | null => within(text, MAX_RATE);
export const typedYears = (text: string): number | null => within(text, MAX_YEARS) || null;

/** What to say of a figure past its limit, which would otherwise just work nothing out. */
export const rateLimit = (text: string): string | null =>
  Number(text) > MAX_RATE ? `Rate can be up to ${MAX_RATE}%.` : null;
export const yearsLimit = (text: string): string | null =>
  Number(text) > MAX_YEARS ? `Tenure can be up to ${MAX_YEARS} years.` : null;

/** The loan page's first amount, in rupee digits. */
export const loanFromPrice = (pricePaise: number): string =>
  String(Math.round((pricePaise * loanToValue(pricePaise)) / 100));

export function lendingNote(pricePaise: number): string {
  const share = Math.round(loanToValue(pricePaise) * 100);
  const band =
    share === 90 ? 'up to ₹30 L' : share === 80 ? 'above ₹30 L and up to ₹75 L' : 'above ₹75 L';
  return `${share}% of the price, the most a bank may lend on a home ${band}.`;
}

export function loanFigures(loanPaise: number, rate: number | null, years: number | null) {
  if (loanPaise <= 0 || rate === null || years === null) return null;
  const emiPaise = monthlyEmiPaise(loanPaise, rate, years);
  const months = Math.round(years * 12);
  return { emiPaise, months, interestPaise: Math.max(0, emiPaise * months - loanPaise) };
}

/** `amount` is null when there is no price to show, and `line` then says why. */
export function affordabilityWords(
  incomePaise: number,
  existingPaise: number,
  rate: number | null,
  years: number | null,
) {
  if (incomePaise <= 0) return { amount: null, line: 'Enter your take-home pay.' };
  if (rate === null || years === null) return { amount: null, line: 'Enter a rate and a tenure.' };
  const { emiPaise, loanPaise, pricePaise } = affordability(
    incomePaise,
    existingPaise,
    rate,
    years,
  );
  if (pricePaise <= 0)
    return { amount: null, line: 'Your current EMIs already use the usual limit.' };
  return {
    amount: formatINR(pricePaise),
    line: `A loan of ${formatINR(loanPaise)}, at ${formatINR(emiPaise)} a month.`,
  };
}

export function rateWords(pricePaise: number, areaText: string): string | null {
  const rate = ratePerSqftRupees(pricePaise, Number(areaText));
  return rate === null ? null : formatINR(rate * 100);
}
