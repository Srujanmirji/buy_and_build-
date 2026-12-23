/**
 * Display formatting for money, area and phone numbers, shared by the website
 * and the app. Money is integer paise everywhere; these turn it into text and
 * back, and nothing else should.
 *
 * Grouping is done by hand rather than with `Intl.NumberFormat('en-IN')`. A
 * JavaScript engine shipped without the en-IN locale data — Hermes on some
 * Android builds — does not throw, it quietly groups the western way:
 * ₹1,000,000 where the price is ₹10,00,000. A wrong number that looks right is
 * the worst kind of bug to find from a customer.
 */

/** 1234567 → "12,34,567": the last three digits, then in twos. */
function groupIndian(whole: number): string {
  const digits = String(whole);
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  return rest === '' ? last3 : `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

/** Integer paise as rupees: 38000 → "₹380", 38050 → "₹380.50". Paise only when there are any. */
export function formatINR(paise: number): string {
  const absolute = Math.abs(paise);
  const remainder = absolute % 100;
  const sign = paise < 0 ? '-' : '';
  const fraction = remainder === 0 ? '' : `.${String(remainder).padStart(2, '0')}`;
  return `${sign}₹${groupIndian(Math.trunc(absolute / 100))}${fraction}`;
}

/**
 * A price range the way buyers are shown materials: "₹360 – ₹400".
 *
 * The server works out the range; this only prints it. Equal ends print once,
 * which should not happen but reads better than "₹400 – ₹400" if it does.
 */
export function formatINRRange(range: { lowPaise: number; highPaise: number }): string {
  if (range.lowPaise === range.highPaise) return formatINR(range.lowPaise);
  return `${formatINR(range.lowPaise)} – ${formatINR(range.highPaise)}`;
}

/**
 * Property prices the way Indian listings quote them: ₹3.5 Cr, ₹85 L.
 *
 * ₹7,50,00,000 on a card is a number people have to count digits on; crore and
 * lakh are how the market quotes property.
 *
 * Rounded to the nearest thousand rupees — the smallest step two decimals of a
 * lakh can show — before the unit is picked. Picking first is how ₹99,99,999
 * came out as "₹100 L" instead of "₹1 Cr".
 */
export function formatPropertyPrice(paise: number): string {
  const rupees = Math.round(paise / 100 / 1_000) * 1_000;
  const CRORE = 10_000_000;
  const LAKH = 100_000;

  if (rupees >= CRORE) return `₹${trimZero(rupees / CRORE)} Cr`;
  if (rupees >= LAKH) return `₹${trimZero(rupees / LAKH)} L`;
  return formatINR(paise);
}

/** 3.50 → "3.5", 3.00 → "3": a trailing zero reads as false precision. */
function trimZero(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, '');
}

/** Square feet, grouped the Indian way: 145000 → "1,45,000 sq.ft". */
export function formatArea(sqft: number): string {
  return `${groupIndian(Math.round(sqft))} sq.ft`;
}

/** The area a card shows for a built home or shop: built-up, else super built-up, else carpet, whichever was given. */
export function listedAreaSqft(listing: {
  builtUpAreaSqft?: number | null;
  superBuiltUpAreaSqft?: number | null;
  carpetAreaSqft?: number | null;
}): number | null {
  return listing.builtUpAreaSqft || listing.superBuiltUpAreaSqft || listing.carpetAreaSqft || null;
}

/** A 10-digit Indian mobile number for display: "+91 98450 12345". Anything else is returned as given. */
export function formatPhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  // Stored numbers carry the country code: +919845012345.
  const national = cleaned.length === 12 && cleaned.startsWith('91') ? cleaned.slice(2) : cleaned;
  return national.length === 10 ? `+91 ${national.slice(0, 5)} ${national.slice(5)}` : phone;
}

/**
 * What was typed or pasted into a mobile number field, as its ten digits.
 *
 * Contacts and keyboards offer "+91 90000 00001" or "09000000001". Keeping the
 * first ten digits of 919000000001 gives a stranger's valid number. 91, 0 or both are
 * dropped only when exactly ten digits follow it: real numbers start with 91 too.
 */
export function mobileDigits(text: string): string {
  return text
    .replace(/\D/g, '')
    .replace(/^(?:91)?0?(?=\d{10}$)/, '')
    .slice(0, 10);
}

/** Referral codes are typed by hand, so case and stray spaces must not matter. */
export function normaliseCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * A price typed by a person, into the integer paise the API takes.
 *
 * People write "45,00,000", sometimes with paise. Multiplying by 100 in
 * floating point is how ₹4,500.50 becomes 450049 paise, so the result is
 * rounded. Null means "that is not a price"; zero is not a price either.
 */
export function parseRupeesToPaise(text: string): number | null {
  const cleaned = text.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const paise = Math.round(Number(cleaned) * 100);
  return paise > 0 ? paise : null;
}
