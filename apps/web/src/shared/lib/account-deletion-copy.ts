import { MATERIALS_ORDERING } from './materials-ordering';

/**
 * What deleting an account does, in the words shown on the account page and on
 * the public /delete-account page that Google Play links to.
 *
 * The app says the same thing (apps/mobile, Account › Delete account); change
 * both together. It must match what the API actually does:
 * apps/api/src/modules/identity/account-deletion.service.ts.
 */
export const DELETION_ERASED = [
  'Your name, phone number, email, address and GSTIN',
  'Saved homes, saved searches and your notifications',
  'Photos, floor plans, videos and voice recordings on your property listings, projects and business pages, and the property papers you sent us',
  'Identity documents you uploaded for seller or agent checks',
  'Your name and number in other people’s leads, and any number of yours that buyers were given',
  'What you wrote in service requests and reviews: briefs, addresses, messages, review text and attached files. Your star ratings stay.',
  'The bank account you gave for referral payouts',
] as const;

export const DELETION_TAKEN_DOWN = [
  'Your property listings, projects and business pages come down and stop appearing anywhere. Their text stays on our records.',
  'Open service requests are withdrawn and unfinished service jobs cancelled. The other side is told.',
] as const;

/** While ordering is off, orders are only ever past ones: what is kept of them is still said. */
export const DELETION_KEPT = [
  MATERIALS_ORDERING
    ? 'Orders, invoices and payment records. Your name and phone number are removed from them; the delivery address, pincode, totals, GST and payment reference stay, because Indian tax and GST law requires us to keep them.'
    : 'Records of anything you have already bought, sold or paid for here, if there are any. Your name and phone number are removed from them; the address, pincode, totals, GST and payment reference stay, because Indian tax and GST law requires us to keep them.',
  'Referral payouts made to you: the amount, the date, the last four digits and IFSC of the account paid, and the bank’s reference.',
] as const;

export const DELETION_FINAL =
  'Deletion happens straight away and cannot be undone. You can sign up again with the same number, as a new account.';

/** Somebody with an order still open is told so, and how to settle it, by the server when they ask to delete. */
export const DELETION_BLOCKED_NOTE = MATERIALS_ORDERING
  ? 'You can’t delete your account while an order is unpaid or on its way, or money is still owed to you. Settle those first. The buyer can cancel an unpaid order from their orders, and it is cancelled automatically after 3 days. If you sell, stop taking new orders first.'
  : 'You can’t delete your account while money is still owed to you or something you bought or sold here is not finished yet. We check when you choose Delete account, and tell you what to settle first and how.';
