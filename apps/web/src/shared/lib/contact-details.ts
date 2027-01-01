/**
 * Every contact detail the site shows a customer, in one place.
 *
 * These were copied by hand into the footer of every page, the support page,
 * the seller hub and the legal documents — six copies of a phone number, four
 * of an email. Replacing them meant finding them all.
 *
 *   - `REGISTERED_ADDRESS` and `GRIEVANCE_OFFICER` are required by the Indian
 *     IT Rules, 2021 — a named officer at a reachable address, published.
 *   - The email domain is `buynbuild.in` (with the N; `buybuild.in` has no mail
 *     server). `support@` is the mailbox; `seller-support@`
 *     needs to exist as an alias of it, or mail to it bounces.
 *
 * Cashfree's reviewers read these pages during merchant KYC.
 */
/** As on the Certificate of Incorporation. */
export const COMPANY_NAME = 'BUY N BUILD INTERNET PRIVATE LIMITED';
export const COMPANY_CIN = 'U47912KA2026PTC228396';
export const COMPANY_GSTIN = '29AAPCB1821J1CR';

export const SUPPORT_EMAIL = 'support@buynbuild.in';
export const SELLER_SUPPORT_EMAIL = 'seller-support@buynbuild.in';

/** Shared with the app, so it lives in the contracts package. */
export { SUPPORT_PHONE } from '@buybuild/contracts/contact-details';

export const REGISTERED_ADDRESS = 
  'The Cowork Spaces, Green Garden, Gokul Road, Hubli Udyamnagar, Hubli, Dharwad, Karnataka - 580030, India';
export const GRIEVANCE_OFFICER = 'Yuvaraj Mallikarjun Koti';

/** A bracketed placeholder, so not to be shown where it would pass for real. */
export const isPlaceholder = (value: string) => value.startsWith('[');
