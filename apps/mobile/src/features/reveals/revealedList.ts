/**
 * The numbers this account has been given, as the list draws them. These were
 * asked for and granted, so showing them again discloses nothing.
 */
import type { ContactRevealEntry, ContactRevealSummary } from '@buybuild/contracts/types';

const KIND = { listing: 'Property', provider: 'Business', project: 'Project' } as const;

export interface RevealedRow {
  id: string;
  title: string;
  kind: (typeof KIND)[ContactRevealEntry['subjectType']];
  /** One or two, E.164. */
  phones: string[];
  revealedAt: string;
  /** Its page in the app. */
  page: { label: string; href: string } | null;
}

export interface RevealedPage {
  remaining: number;
  quota: number;
  rows: RevealedRow[];
}

function pageOf({
  subjectType,
  subjectCode,
}: ContactRevealEntry): NonNullable<RevealedRow['page']> {
  const code = encodeURIComponent(subjectCode);
  if (subjectType === 'listing') return { label: 'Open home', href: `/properties/${code}` };
  if (subjectType === 'provider') return { label: 'Open business', href: `/services/${code}` };
  return { label: 'Open project', href: `/properties/projects/${code}` };
}

export function revealedPage({
  items,
  monthlyQuota,
  revealsRemaining,
}: ContactRevealSummary): RevealedPage {
  return {
    remaining: Math.max(0, Math.min(revealsRemaining, monthlyQuota)),
    quota: monthlyQuota,
    rows: items.map((item) => ({
      id: item.id,
      title: item.subjectName || item.subjectCode,
      kind: KIND[item.subjectType],
      // Never the same number on two lines.
      phones:
        item.secondaryPhone && item.secondaryPhone !== item.phone
          ? [item.phone, item.secondaryPhone]
          : [item.phone],
      revealedAt: item.revealedAt,
      page: pageOf(item),
    })),
  };
}
