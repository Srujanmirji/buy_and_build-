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

  // The last three digits, then in twos: 1234567 becomes 12,34,567.
  const last3 = rupees.slice(-3);
  const rest = rupees.slice(0, -3);
  const grouped =
    rest === '' ? last3 : `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;

  const sign = paise < 0 ? '-' : '';
  const fraction = remainder === 0 ? '' : `.${String(remainder).padStart(2, '0')}`;

  return `${sign}₹${grouped}${fraction}`;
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
