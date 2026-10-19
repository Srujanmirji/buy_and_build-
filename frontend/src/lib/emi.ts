/**
 * An EMI estimate for a home on sale. An estimate, never an offer.
 *
 * This site once showed home loans "at 8.35%" and "at 8.50%" from banks that
 * had offered nothing. The figure here is labelled with every assumption it
 * rests on, wherever it appears, so a buyer can tell it from a quote — the
 * lender's rate decides the real number.
 */
export const EMI_ASSUMED_ANNUAL_RATE_PERCENT = 8.5;
export const EMI_ASSUMED_YEARS = 20;

/**
 * Homes only. Plots, shops, offices and farmland are financed on different
 * terms — a plot loan is not a home loan — so a home-loan EMI would mislead.
 */
const FINANCED_AS_HOMES = new Set(['apartment', 'villa']);

const LAKH_PAISE = 100_000_00;

/**
 * How much of the price a bank may lend: the RBI's loan-to-value ceilings for
 * home loans. Up to ₹30 lakh, 90%; to ₹75 lakh, 80%; above that, 75%.
 */
export function loanToValue(pricePaise: number): number {
  if (pricePaise <= 30 * LAKH_PAISE) return 0.9;
  if (pricePaise <= 75 * LAKH_PAISE) return 0.8;
  return 0.75;
}

export interface EmiEstimate {
  /** Per month, in paise, rounded to the rupee. */
  emiPaise: number;
  loanPaise: number;
  loanToValue: number;
}

/** Null when there is no estimate worth showing: no price, or not a home. */
export function estimateEmi(pricePaise: number | null | undefined, propertyType: string): EmiEstimate | null {
  if (!pricePaise || pricePaise <= 0 || !FINANCED_AS_HOMES.has(propertyType)) return null;

  const ratio = loanToValue(pricePaise);
  const loanPaise = Math.round(pricePaise * ratio);
  const monthlyRate = EMI_ASSUMED_ANNUAL_RATE_PERCENT / 100 / 12;
  const months = EMI_ASSUMED_YEARS * 12;
  const growth = (1 + monthlyRate) ** months;
  const emi = (loanPaise * monthlyRate * growth) / (growth - 1);

  return { emiPaise: Math.round(emi / 100) * 100, loanPaise, loanToValue: ratio };
}

/**
 * Today's date in India, as YYYY-MM-DD — the same on the server and in the
 * browser, so "Available now" cannot render one way and hydrate another.
 */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

/** "Now", "From 5 Nov", or null when the poster did not say. */
export function availabilityLabel(availableFrom: string | null | undefined, now = new Date()): string | null {
  if (!availableFrom) return null;
  if (availableFrom <= todayInIndia(now)) return 'Now';

  const date = new Date(`${availableFrom}T00:00:00+05:30`);
  return `From ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(date)}`;
}
