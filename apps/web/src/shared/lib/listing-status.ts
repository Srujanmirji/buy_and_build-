/** What each listing status reads as to its owner, in the order the owner cares about. Admins see the same words. */
export const LISTING_STATUS: Record<string, { label: string; style: string }> = {
  published: { label: 'Live', style: 'bg-emerald-100 text-emerald-800' },
  pending_review: { label: 'Waiting for approval', style: 'bg-amber-100 text-amber-900' },
  draft: { label: 'Draft, not published', style: 'bg-slate-200 text-slate-700' },
  paused: { label: 'Paused', style: 'bg-slate-200 text-slate-700' },
  under_review: { label: 'Hidden for a check', style: 'bg-amber-100 text-amber-900' },
  unavailable: { label: 'Sold or rented', style: 'bg-slate-200 text-slate-700' },
  rejected: { label: 'Taken down', style: 'bg-rose-100 text-rose-800' },
  archived: { label: 'Archived', style: 'bg-slate-200 text-slate-700' },
};
