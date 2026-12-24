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
    text: 'Your listings, projects and business pages. Open service requests are withdrawn and unfinished jobs cancelled.',
  },
  {
    heading: 'Kept for tax records',
    text: 'Invoices, payments and referral payouts, with the address but not your name or number.',
  },
] as const;

export const DELETION_FINAL =
  'Star ratings you gave also stay. You can sign up again with the same number, as a new account.';
