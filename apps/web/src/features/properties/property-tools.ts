import { loanToValue } from '../../shared/lib/emi';

/**
 * The arithmetic behind the property tools. Money in and out is integer
 * paise; rates are annual percentages. Estimates only: a lender's own rate,
 * fees and rules decide the real figures, and the page says so.
 */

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
