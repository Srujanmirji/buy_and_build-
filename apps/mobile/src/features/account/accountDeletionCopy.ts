/**
 * What deleting an account does. Word for word the website's
 * (apps/web/src/shared/lib/account-deletion-copy.ts, also on the public
 * /delete-account page): change both together, and keep both true to
 * apps/api/src/modules/identity/account-deletion.service.ts.
 */
export const DELETION_GROUPS = [
  {
    heading: 'Erased',
    items: [
      'Your name, phone number, email, address and GSTIN',
      'Saved homes, saved searches and your notifications',
      'Photos, floor plans, videos and voice recordings on your property listings, projects and business pages, and the property papers you sent us',
      'Identity documents you uploaded for seller or agent checks',
      'Your name and number in other people’s leads, and any number of yours that buyers were given',
      'What you wrote in service requests and reviews: briefs, addresses, messages, review text and attached files. Your star ratings stay.',
      'The bank account you gave for referral payouts',
    ],
  },
  {
    heading: 'Taken down',
    items: [
      'Your property listings, projects and business pages come down and stop appearing anywhere. Their text stays on our records.',
      'Open service requests are withdrawn and unfinished service jobs cancelled. The other side is told.',
    ],
  },
  {
    heading: 'Kept for tax records',
    items: [
      'Orders, invoices and payment records. Your name and phone number are removed from them; the delivery address, pincode, totals, GST and payment reference stay, because Indian tax and GST law requires us to keep them.',
      'Referral payouts made to you: the amount, the date, the last four digits and IFSC of the account paid, and the bank’s reference.',
    ],
  },
] as const;

export const DELETION_FINAL =
  'Deletion happens straight away and cannot be undone. You can sign up again with the same number, as a new account.';
