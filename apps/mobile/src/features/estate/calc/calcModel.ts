import { formatINR } from '@buybuild/utils/formatters';
import {
  AFFORDABLE_SHARE_OF_INCOME,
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

/** The lengths of loan set beside each other. */
const TENURES = [15, 20, 25];

/** What other lengths of loan would cost, the chosen one among them. */
export function tenureChoices(loanPaise: number, rate: number | null, years: number | null) {
  const lengths =
    years === null || TENURES.includes(years) ? TENURES : [...TENURES, years].sort((a, b) => a - b);
  return lengths.flatMap((length) => {
    const figures = loanFigures(loanPaise, rate, length);
    return figures ? [{ years: length, isPick: length === years, ...figures }] : [];
  });
}

/** Whether a payment fits an income, by the limit the affordability sum uses. Null until there is an income. */
export function fitWords(emiPaise: number, existingPaise: number, incomePaise: number) {
  if (incomePaise <= 0) return null;
  const share = (emiPaise + existingPaise) / incomePaise;
  const limit = Math.round(AFFORDABLE_SHARE_OF_INCOME * 100);
  const isFit = share <= AFFORDABLE_SHARE_OF_INCOME;
  // Rounded up past the limit, or 50.2% would read as "50%" beside "too much".
  const percent = isFit ? Math.floor(share * 100) : Math.ceil(share * 100);
  const loans = existingPaise > 0 ? 'With your other loans, it takes' : 'It takes';
  return {
    isFit,
    title: isFit ? 'Yes, this fits' : 'This may be too much',
    line: `${loans} ${percent}% of your income. Banks usually stop near ${limit}%.`,
  };
}

/** How far along a slider a value sits, 0 to 1. */
export const shareAlong = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;

/** One step up or down a slider, for a screen reader. To two places, as below. */
export const stepBy = (value: number, by: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number((value + by).toFixed(2))));

/** The value at a place along a slider, on its nearest step. */
export function valueAlong(share: number, min: number, max: number, step: number): number {
  const at = min + Math.min(1, Math.max(0, share)) * (max - min);
  // To two places: a 0.1 step otherwise gives 8.700000000000001.
  return Math.min(max, Number((Math.round(at / step) * step).toFixed(2)));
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
