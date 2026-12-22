/**
 * Every contact detail the site shows a customer, in one place.
 *
 * These were copied by hand into the footer of every page, the support page,
 * the seller hub and the legal documents — six copies of a phone number, four
 * of an email. Replacing them meant finding them all, and the ones that are
 * still placeholders do not look like placeholders.
 *
 * NOT YET REAL. Everything marked below is invented and must be replaced with
 * the client's actual details before launch:
 *
 *   - `SUPPORT_PHONE` is 1800 123 4567. It reads like a working toll-free
 *     number, which is worse than an obvious placeholder: nobody reviewing
 *     the site spots it, and customers ring it and get nothing.
 *   - `REGISTERED_ADDRESS` and `GRIEVANCE_OFFICER` are required by the Indian
 *     IT Rules, 2021 — a named officer at a reachable address, published.
 *   - The email domain is `buynbuild.in` (with the N; `buybuild.in` has no mail
 *     server). `support@` is the mailbox; `grievance@` and `seller-support@`
 *     need to exist as aliases of it, or mail to them bounces.
 *
 * Cashfree's reviewers read these pages during merchant KYC.
 */
/** As on the Certificate of Incorporation. */
export const COMPANY_NAME = 'BUY N BUILD INTERNET PRIVATE LIMITED';
export const COMPANY_CIN = 'U47912KA2026PTC228396';
export const COMPANY_GSTIN = '29AAPCB1821J1CR';

export const SUPPORT_EMAIL = 'support@buynbuild.in';
export const GRIEVANCE_EMAIL = 'grievance@buynbuild.in';
export const SELLER_SUPPORT_EMAIL = 'seller-support@buynbuild.in';

/**
 * Null until the client gives a number that someone answers. Every place that
 * shows a phone line hides it while this is null — 1800 123 4567 read like a
 * working toll-free number and customers would have rung it.
 */
export const SUPPORT_PHONE: string | null = null;

export const REGISTERED_ADDRESS = 
  'The Cowork Spaces, Green Garden, Gokul Road, Hubli Udyamnagar, Hubli, Dharwad, Karnataka - 580030, India';
export const GRIEVANCE_OFFICER = 'Yuvaraj Mallikarjun Koti';

/** A bracketed placeholder, so not to be shown where it would pass for real. */
export const isPlaceholder = (value: string) => value.startsWith('[');
