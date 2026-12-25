/**
 * Home loan and price arithmetic, shared by the website's calculators and the
 * app's. Money in and out is integer paise; rates are annual percentages.
 * Estimates only: a lender's own rate, fees and rules decide the real figures,
 * and every screen that shows one says so.
 */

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
export function estimateEmi(
  pricePaise: number | null | undefined,
  propertyType: string,
): EmiEstimate | null {
  if (!pricePaise || pricePaise <= 0 || !FINANCED_AS_HOMES.has(propertyType)) return null;

  const ratio = loanToValue(pricePaise);
  const loanPaise = Math.round(pricePaise * ratio);
  const monthlyRate = EMI_ASSUMED_ANNUAL_RATE_PERCENT / 100 / 12;
  const months = EMI_ASSUMED_YEARS * 12;
  const growth = (1 + monthlyRate) ** months;
  const emi = (loanPaise * monthlyRate * growth) / (growth - 1);

  return { emiPaise: Math.round(emi / 100) * 100, loanPaise, loanToValue: ratio };
}

/** The share of take-home pay lenders commonly allow for all EMIs together. */
export const AFFORDABLE_SHARE_OF_INCOME = 0.5;

/** Monthly EMI in paise, rounded to the rupee. A zero rate repays in equal parts. */
export function monthlyEmiPaise(
  loanPaise: number,
  annualRatePercent: number,
  years: number,
): number {
  const months = Math.round(years * 12);
  if (loanPaise <= 0 || months <= 0) return 0;
  const rate = annualRatePercent / 100 / 12;
  const emi =
    rate === 0
      ? loanPaise / months
      : (loanPaise * rate * (1 + rate) ** months) / ((1 + rate) ** months - 1);
  return Math.round(emi / 100) * 100;
}

/** The loan an EMI repays: the EMI formula, run backwards. */
export function loanForEmiPaise(
  emiPaise: number,
  annualRatePercent: number,
  years: number,
): number {
  const months = Math.round(years * 12);
  if (emiPaise <= 0 || months <= 0) return 0;
  const rate = annualRatePercent / 100 / 12;
  const loan =
    rate === 0
      ? emiPaise * months
      : (emiPaise * ((1 + rate) ** months - 1)) / (rate * (1 + rate) ** months);
  return Math.round(loan / 100) * 100;
}

export interface Affordability {
  emiPaise: number;
  loanPaise: number;
  /** Loan plus the buyer's own share, at the loan-to-value ceiling for that price. */
  pricePaise: number;
}

/** What a monthly income can carry, after the EMIs already being paid. */
export function affordability(
  monthlyIncomePaise: number,
  existingEmiPaise: number,
  annualRatePercent: number,
  years: number,
): Affordability {
  const emiPaise = Math.max(
    0,
    Math.floor(monthlyIncomePaise * AFFORDABLE_SHARE_OF_INCOME) - existingEmiPaise,
  );
  const loanPaise = loanForEmiPaise(emiPaise, annualRatePercent, years);
  // The ceiling depends on the price, so try each band and keep the highest
  // that fits, to the nearest ₹1,000: an estimate should not look exact.
  const pricePaise = [0.9, 0.8, 0.75]
    .map((ratio) => Math.ceil(loanPaise / ratio / 1_000_00) * 1_000_00)
    .filter((price) => loanPaise <= price * loanToValue(price) + 100)
    .reduce((best, price) => Math.max(best, price), loanPaise);
  return { emiPaise, loanPaise, pricePaise };
}

/** Rupees per square foot, rounded. Null without a usable area. */
export function ratePerSqftRupees(pricePaise: number, areaSqft: number): number | null {
  if (pricePaise <= 0 || !Number.isFinite(areaSqft) || areaSqft <= 0) return null;
  return Math.round(pricePaise / 100 / areaSqft);
}
