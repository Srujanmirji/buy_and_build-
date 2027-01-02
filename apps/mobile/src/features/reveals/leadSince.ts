/** The date ranges of the leads list, as `?since=` holds them: the website's own. */
export const LEAD_SINCE_OPTIONS = [
  { id: null, label: 'Any time' },
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
] as const;

export type LeadSince = Exclude<(typeof LEAD_SINCE_OPTIONS)[number]['id'], null>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The range in the address, or null for any time and for one that is not offered. */
export function asLeadSince(value: string | undefined): LeadSince | null {
  return LEAD_SINCE_OPTIONS.find((option) => option.id === value)?.id ?? null;
}

/** Leads from the last `days` days, or all of them. */
export function leadsSince<T extends { revealedAt: string }>(
  leads: readonly T[],
  days: LeadSince | null,
  now: Date,
): readonly T[] {
  if (days === null) return leads;
  const from = now.getTime() - Number(days) * DAY_MS;
  return leads.filter((lead) => new Date(lead.revealedAt).getTime() >= from);
}
