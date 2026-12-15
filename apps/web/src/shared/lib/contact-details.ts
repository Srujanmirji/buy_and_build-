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
 *   - The email domain is `buybuild.in`, while the app is `in.buynbuild.app`
 *     and the brand is written "Buy N Build". One of those is wrong, and if
 *     it is the domain then every support address here is unreachable.
 *
 * Cashfree's reviewers read these pages during merchant KYC.
 */
export const SUPPORT_EMAIL = 'support@buybuild.in';
export const GRIEVANCE_EMAIL = 'grievance@buybuild.in';
export const SELLER_SUPPORT_EMAIL = 'seller-support@buybuild.in';

/**
 * Null until the client gives a number that someone answers. Every place that
 * shows a phone line hides it while this is null — 1800 123 4567 read like a
 * working toll-free number and customers would have rung it.
 */
export const SUPPORT_PHONE: string | null = null;

/** Placeholder, and visibly so — deliberately, so it cannot ship unnoticed. */
export const REGISTERED_ADDRESS = '[REGISTERED ADDRESS — to be completed before launch]';
export const GRIEVANCE_OFFICER = '[GRIEVANCE OFFICER NAME — to be completed before launch]';

/** Still one of the bracketed placeholders above, so not to be shown where it would pass for real. */
export const isPlaceholder = (value: string) => value.startsWith('[');
