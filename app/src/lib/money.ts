/**
 * Integer paise, written the way an Indian price is written.
 *
 * The website uses `Intl.NumberFormat('en-IN')`. This does the grouping by
 * hand on purpose: a JavaScript engine shipped without the en-IN locale data
 * does not throw, it quietly groups the western way — ₹1,000,000 where the
 * price is ₹10,00,000 — and a wrong number that looks right is the worst kind
 * of bug to find from a customer. Eight lines and a test beat that.
 *
 * Paise are shown only when there are any: ₹380, not ₹380.00.
 */
export function formatPaise(paise: number): string {
  const absolute = Math.abs(paise);
  const rupees = String(Math.trunc(absolute / 100));
  const remainder = absolute % 100;

  const sign = paise < 0 ? '-' : '';
  const fraction = remainder === 0 ? '' : `.${String(remainder).padStart(2, '0')}`;

  return `${sign}₹${groupIndian(rupees)}${fraction}`;
}

/** The last three digits, then in twos: 1234567 becomes 12,34,567. */
function groupIndian(digits: string): string {
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  return rest === '' ? last3 : `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

const LAKH = 100_000;
const CRORE = 10_000_000;

/**
 * Property prices the way Indian listings quote them: ₹8.8 Cr, ₹85 L.
 *
 * ₹8,80,00,000 is correct and unreadable on a card — people count digits on
 * it. The website's `formatPropertyPrice` makes the same call; this is a port,
 * not an import, because the app does its own digit grouping (see above).
 *
 * The rupees are rounded to the nearest thousand — the smallest step two
 * decimals of a lakh can show — *before* the unit is picked. Picking first is
 * how ₹99,99,999 comes out as "₹100 L" instead of "₹1 Cr".
 */
export function formatPropertyPrice(paise: number): string {
  const rupees = Math.round(paise / 100 / 1_000) * 1_000;

  if (rupees >= CRORE) return `₹${trimZero(rupees / CRORE)} Cr`;
  if (rupees >= LAKH) return `₹${trimZero(rupees / LAKH)} L`;
  return formatPaise(paise);
}

/** 8.80 → "8.8", 6.00 → "6". A trailing zero reads as precision nobody has. */
function trimZero(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, '');
}

/** Built-up area, grouped the same way as money: 12,500 sq ft. */
export function formatSqft(sqft: number): string {
  return `${groupIndian(String(Math.round(sqft)))} sq ft`;
}

/**
 * A price typed by a person, into the integer paise the API takes.
 *
 * People write prices with commas and spaces — "45,00,000" — and sometimes
 * with paise. Everything money-shaped is integer paise on the wire, and
 * multiplying by 100 in floating point is how ₹4,500.50 becomes 450049 paise,
 * so the result is rounded rather than truncated.
 *
 * Null means "that is not a price", which the caller shows as an error. Zero
 * is not a price either: nobody sells a property for nothing, and a silent
 * zero is worse than a rejected form.
 */
export function parseRupeesToPaise(text: string): number | null {
  const cleaned = text.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const paise = Math.round(Number(cleaned) * 100);

  return paise > 0 ? paise : null;
}
