/**
 * What deleting an account does. Word for word the website's
 * (apps/web/src/features/account/account-deletion-copy.ts, also on the public
 * /delete-account page): change both together, and keep both true to
 * apps/api/src/modules/identity/account-deletion.service.ts.
 */
export const DELETION_GROUPS = [
  {
    heading: 'Erased',
    items: [
      'Your name, phone number, email, address and GSTIN',
      'Saved homes, saved searches and your notifications',
      'Identity documents you uploaded for seller or agent checks',
      'Your name and number in other people’s leads, and any number of yours that buyers were given',
    ],
  },
  {
    heading: 'Taken down',
    items: ['Your property listings, projects and business pages come down and stop appearing anywhere'],
  },
  {
    heading: 'Kept, without your name',
    items: [
      'Orders, invoices and payment records, without your name attached. Indian tax and GST law requires us to keep them.',
    ],
  },
] as const;

export const DELETION_FINAL =
  'Deletion happens straight away and cannot be undone. You can sign up again with the same number, as a new account.';
