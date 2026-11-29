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

const CONTACT_PATTERNS = [
  // Seven or more digits, allowing spaces, dots, dashes and brackets between them.
  /(?:\+\s*)?\d(?:[\s().-]*\d){6,}/,
  /[^\s@]+@[^\s@]+\.[a-z]{2,}/i,
  /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|in|net|org|co|io|biz|info|me)\b/i,
  /\bwa\.me\b|\bwhats\s*app\b|\bcall\s+(?:me|us)\b|\bph(?:one)?\s*(?:no|number)?\s*[:.-]/i,
];

/** What the form and the API say when they refuse it. */
export const CONTACT_DETAILS_MESSAGE =
  'Leave out phone numbers, emails and links — customers reach you through BuyNBuild.';
