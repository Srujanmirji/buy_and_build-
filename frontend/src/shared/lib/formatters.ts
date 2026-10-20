/**
 * Format integer paise into Indian Rupee string (e.g. 38000 paise -> ₹380)
 */
export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(rupees);
}

/**
 * Format area in square feet
 */
export function formatArea(sqft: number): string {
  return `${new Intl.NumberFormat('en-IN').format(sqft)} sq.ft`;
}

/**
 * Format 10-digit Indian phone number for display
 */
export function formatPhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 10) {
    return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
  }
  return phone;
}

/**
 * Property prices, the way Indian listings write them: ₹3.5 Cr, ₹85 L.
 *
 * `formatINR` is correct but unreadable at this scale — ₹7,50,00,000 on a card
 * is a number people have to count digits on. Crore and lakh are how the
 * market actually quotes property, so the card should too.
 */
export function formatPropertyPrice(paise: number): string {
  const rupees = paise / 100;
  const CRORE = 10_000_000;
  const LAKH = 100_000;

  if (rupees >= CRORE) return `₹${trimZero(rupees / CRORE)} Cr`;
  if (rupees >= LAKH) return `₹${trimZero(rupees / LAKH)} L`;
  return formatINR(paise);
}

/** 3.50 -> "3.5", 3.00 -> "3" — a trailing zero reads as false precision. */
function trimZero(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, '');
}

/** Referral codes are typed by hand, so case and stray spaces must not matter. */
export function normaliseCode(code: string): string {
  return code.trim().toUpperCase();
}
