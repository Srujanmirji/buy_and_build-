/**
 * Whether free text carries a way to reach someone directly.
 *
 * A professional's number is revealed through BuyNBuild's contact access —
 * free for subscribers, a counted reveal for everyone else. A number typed
 * into a business name or an "about" line would skip that, so the onboarding
 * form refuses it as the user types and the API refuses it again on save.
 *
 * It looks for the shapes people actually use: a phone number of 7 digits or
 * more however it is spaced or punctuated (+91 98450 12345, 98450-12345,
 * (0836) 2345678), an email address, a link, and "WhatsApp me"-style
 * invitations. Ordinary names that contain a short number — "Sai 24x7
 * Electricals", "Shop No 12" — pass.
 */
export function hasContactDetails(text: string): boolean {
  return CONTACT_PATTERNS.some((pattern) => pattern.test(text));
}

// Seven or more digits, allowing spaces, dots, dashes and brackets between them.
const DIGITS = /(?:\+\s*)?\(?\d(?:[\s().-]*\d){6,}/;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
// A domain label of two or more characters, so B.Com and M.Com are degrees.
const LINK = /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]{2,}\.(?:com|in|net|org|co|io|biz|info|me)\b/i;
// "Ph:" or "Phone no." but not the "Ph." of Ph.D.
const INVITE =
  /\bwa\.me\b|\bwhats\s*app\b|\bcall\s+(?:me|us)\b|\bph(?:one)?\s*(?:no|number)?\s*[:.-](?![a-z])/i;

// Not global: a global regex keeps lastIndex between calls, so `test` on the
// same text would answer yes, then no.
const CONTACT_PATTERNS = [DIGITS, EMAIL, LINK, INVITE];

// Fresh global copies for replace. Emails and links go before digits, so a
// number inside an address is removed with the address, not half of it.
const SCRUB_PATTERNS = [EMAIL, LINK, DIGITS, INVITE].map(
  (pattern) => new RegExp(pattern.source, `${pattern.flags}g`),
);

// BuyNBuild's own references (BNB-2026-482913, PROP-…, SRV-…, PRJ-…,
// BNB-HELP-…) look like long digit runs, but quoting one is how a buyer and
// seller talk about an order. A code with more digits running on from either
// side is not kept: "SRV-2026-098450 12345" hides 098450 12345 in it.
// ponytail: an invented code still carries six free digits; the rest of a
// number has to sit away from it, where it is caught.
const PLATFORM_CODE =
  /(?<!\d[\s().-]*)\b((?:BNB(?:-(?:HELP|SELLER|AGENT))?|PROP|SRV|PRJ)-20\d{2}-\d{6})\b(?![\s().-]*\d)/i;

/**
 * The text with every contact detail `hasContactDetails` looks for replaced by
 * a placeholder, for free text that is shown to someone else: a package, a
 * quote, a message. Platform codes are kept. Long digit runs that are not
 * numbers (a budget written without commas, a date) are removed too; that is
 * the price of catching every way a phone number is written.
 */
export function scrubContactDetails(text: string): string {
  return text
    .split(PLATFORM_CODE)
    .map((part, index) =>
      // split with a capture group puts the codes at the odd indexes.
      index % 2 === 1
        ? part
        : SCRUB_PATTERNS.reduce((rest, pattern) => rest.replace(pattern, REMOVED), part),
    )
    .join('');
}

const REMOVED = '[contact details removed]';

/**
 * Why a listing's title or description is refused, or null when it is fine.
 * Buyers reach a poster through Buy N Build, so a phone number, email or link
 * is refused; a platform code like PROP-2026-000001 passes. The post form and
 * the API both ask this, so they agree and the wording lives once.
 */
export function listingTextProblem(field: 'title' | 'description', text: string): string | null {
  return scrubContactDetails(text) === text
    ? null
    : `Remove phone numbers, emails and links from the ${field}; buyers reach you through Buy N Build.`;
}

/** What the form and the API say when they refuse it. */
export const CONTACT_DETAILS_MESSAGE =
  'Leave out phone numbers, emails and links — customers reach you through BuyNBuild.';
