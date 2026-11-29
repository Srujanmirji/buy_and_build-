import type { LeadStatus, ReceivedContactReveal } from '@buybuild/contracts/types';

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  called: 'Called',
  visit_planned: 'Visit planned',
  closed: 'Closed',
};

/**
 * A spreadsheet reads a cell starting with = + - @ as a formula, so text a
 * buyer typed (their name) could run in the owner's Excel. Such cells are
 * prefixed with an apostrophe, which spreadsheets show as plain text.
 */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** An Indian mobile as its 10 digits, which no spreadsheet mistakes for a formula. */
function phoneCell(phone: string): string {
  return phone.startsWith('+91') ? phone.slice(3) : phone;
}

/** Where a lead's subject lives on the site. */
export function leadSubjectPath(lead: Pick<ReceivedContactReveal, 'subjectType' | 'subjectCode'>): string {
  if (lead.subjectType === 'project') return `/properties/projects/${lead.subjectCode}`;
  return `/${lead.subjectType === 'listing' ? 'properties' : 'services'}/${lead.subjectCode}`;
}

/** The leads as CSV, one row each, in the order given. */
export function leadsCsv(leads: ReceivedContactReveal[]): string {
  const rows = [
    ['Asked on', 'Name', 'Phone', 'Asked about', 'Code', 'Type', 'Message', 'Status', 'Note'],
    ...leads.map((lead) => [
      lead.revealedAt.slice(0, 10),
      lead.buyerName ?? '',
      phoneCell(lead.buyerPhone),
      lead.subjectName,
      lead.subjectCode,
      lead.kind === 'enquiry' ? 'Enquiry' : 'Number revealed',
      lead.message ?? '',
      LEAD_STATUS_LABELS[lead.status],
      lead.note ?? '',
    ]),
  ];
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** The date range choices for the leads list, as `?since=` holds them. */
export const LEAD_SINCE_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
] as const;

/** Leads from the last `days` days, or all of them when it is not a choice we offer. */
export function leadsSince<T extends { revealedAt: string }>(
  leads: T[],
  days: string | null,
  now: Date,
): T[] {
  const span = LEAD_SINCE_OPTIONS.find((option) => option.value !== '' && option.value === days);
  if (!span) return leads;
  const from = now.getTime() - Number(span.value) * 24 * 60 * 60 * 1000;
  return leads.filter((lead) => new Date(lead.revealedAt).getTime() >= from);
}
