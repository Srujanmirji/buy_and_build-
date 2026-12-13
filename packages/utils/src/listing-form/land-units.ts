import type { SubmitListingRequest } from '@buybuild/contracts/types';

/**
 * The units an area is typed in, and how many square feet each is. The API
 * stores square feet, plus the unit the poster typed in so it can be shown
 * back to them in it.
 */
export type AreaUnit = NonNullable<SubmitListingRequest['areaUnit']>;

/** Bigha has no fixed size: its sq ft come from the poster, per property (see BIGHA_SQFT_BY_STATE). */
export const AREA_UNITS: ReadonlyArray<{ value: AreaUnit; label: string; sqft: number }> = [
  { value: 'sqft', label: 'sq ft', sqft: 1 },
  { value: 'sqyd', label: 'sq yd', sqft: 9 },
  { value: 'sqm', label: 'sq m', sqft: 10.7639 },
  { value: 'acre', label: 'acre', sqft: 43560 },
  { value: 'hectare', label: 'hectare', sqft: 107639.104 },
  { value: 'cents', label: 'cents', sqft: 435.6 },
  { value: 'marla', label: 'marla', sqft: 272.25 },
  { value: 'bigha', label: 'bigha', sqft: 0 },
];

/**
 * Sq ft in one bigha, by state, keyed as the pincode lookup names the state.
 *
 * A starting value only: a bigha varies by district (western Uttar Pradesh
 * 6,806; Punjab's bigha-biswa areas 9,075), and the land record
 * (khatauni / jamabandi / 7-12) decides. That is why the form shows this value
 * and lets the poster change it.
 * Sources: Wikipedia "Bigha" and "Measurement of land in Punjab", 1acre.in
 * state converters, Kotak "understanding bigha", DoLR Glossary of Revenue Terms.
 */
export const BIGHA_SQFT_BY_STATE: Readonly<Record<string, number>> = {
  Assam: 14400,
  'West Bengal': 14400,
  Tripura: 14400,
  Bihar: 27220,
  Jharkhand: 27211,
  Rajasthan: 27225,
  Gujarat: 17424,
  'Madhya Pradesh': 12000,
  'Himachal Pradesh': 8712,
  Uttarakhand: 6804,
  'Uttar Pradesh': 27000,
  Punjab: 21780,
  Haryana: 9075,
  Delhi: 9075,
};

/** The state's usual bigha in sq ft, or undefined where it has none. Casing-proof. */
export function bighaDefault(state: string): number | undefined {
  const wanted = state.trim().toLowerCase();
  const key = Object.keys(BIGHA_SQFT_BY_STATE).find((name) => name.toLowerCase() === wanted);
  return key === undefined ? undefined : BIGHA_SQFT_BY_STATE[key];
}

/** Sq ft in one of `unit`; for bigha, the poster's own figure. Undefined when it is not known. */
export function sqftPerUnit(unit: AreaUnit, bighaSqft?: number): number | undefined {
  if (unit === 'bigha') return bighaSqft !== undefined && bighaSqft > 0 ? bighaSqft : undefined;
  return AREA_UNITS.find((option) => option.value === unit)?.sqft ?? 1;
}

/** An area typed in any unit, as whole square feet; the API stores sq ft only. */
export function inSqft(text: string, unit: AreaUnit, bighaSqft?: number): number | undefined {
  const value = Number(text.replace(/,/g, '').trim());
  const factor = sqftPerUnit(unit, bighaSqft);
  if (text.trim() === '' || !Number.isFinite(value) || value <= 0 || factor === undefined) return undefined;
  return Math.round(value * factor);
}

/** Stored sq ft as text in `unit`: the shortest figure that gives the same sq ft back. */
export function fromSqft(sqft: number | null | undefined, unit: AreaUnit, bighaSqft?: number): string {
  if (sqft == null) return '';
  const factor = sqftPerUnit(unit, bighaSqft) ?? 1;
  for (let places = 0; places <= 8; places += 1) {
    const text = String(Number((sqft / factor).toFixed(places)));
    if (inSqft(text, unit, bighaSqft) === sqft) return text;
  }
  return String(sqft / factor);
}
