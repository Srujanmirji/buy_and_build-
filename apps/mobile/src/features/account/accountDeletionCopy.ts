/**
 * What deleting an account does, in the app design's short words. The full
 * list is the website's (apps/web/src/shared/lib/account-deletion-copy.ts, on
 * the public /delete-account page, linked from Account › More): keep both true
 * to apps/api/src/modules/identity/account-deletion.service.ts.
 */
export const DELETION_GROUPS = [
  {
    heading: 'Erased',
    text: 'Your name, number, email, address, GSTIN and bank account. Saved homes, searches, messages, notifications and documents.',
  },
  {
    heading: 'Taken down',
    text: 'Your listings, projects and business pages. Their text stays on our records. Open service requests are withdrawn and unfinished jobs cancelled.',
  },
  {
    heading: 'Kept for tax records',
    text: 'Invoices and payments, with the address but not your name or number. Referral payouts, with the last four digits and IFSC of the account paid.',
  },
] as const;

export const DELETION_FINAL =
  'Deletion happens straight away. Star ratings you gave stay. You can sign up again with the same number, as a new account.';
