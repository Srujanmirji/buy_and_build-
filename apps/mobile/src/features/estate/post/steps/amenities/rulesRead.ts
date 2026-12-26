import { livingAsks } from '@buybuild/utils/listing-form/post-living';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';

/** The rules as a guest or a tenant will read them, from the answers so far. Nothing is said of a question left open. */

export type RuleKind = 'time' | 'allowed' | 'refused' | 'stay' | 'notice';
export interface RuleLine {
  kind: RuleKind;
  text: string;
}

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "22:30" as "10:30 pm"; empty while it is not a time yet. */
export function clockTime(text: string): string {
  const [, hour, minute] = TIME.exec(text.trim()) ?? [];
  if (hour === undefined || minute === undefined) return '';
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'am' : 'pm'}`;
}

const counted = (count: string, unit: string) => `${Number(count)} ${unit}${Number(count) === 1 ? '' : 's'}`;

/** "Stay at least 6 months" and "Give 1 month of notice". */
function spanLines(stay: string, notice: string, unit: string): RuleLine[] {
  return [
    ...(Number(stay) > 0 ? [{ kind: 'stay' as const, text: `Stay at least ${counted(stay, unit)}` }] : []),
    ...(Number(notice) > 0 ? [{ kind: 'notice' as const, text: `Give ${counted(notice, unit)} of notice` }] : []),
  ];
}

const allowed = (answer: '' | 'yes' | 'no', yes: string, no: string): RuleLine[] =>
  answer === '' ? [] : [answer === 'yes' ? { kind: 'allowed', text: yes } : { kind: 'refused', text: no }];

const PEOPLE: Record<OwnerListingDraft['tenants'][number], string> = {
  family: 'family',
  bachelor_men: 'single men',
  bachelor_women: 'single women',
  company: 'company lease',
};

/** "Family, single women or company lease"; empty when anyone can. */
function whoLine(tenants: OwnerListingDraft['tenants']): string {
  const names = (Object.keys(PEOPLE) as (keyof typeof PEOPLE)[]).filter((tenant) => tenants.includes(tenant)).map((tenant) => PEOPLE[tenant]);
  if (names.length === 0 || names.length === Object.keys(PEOPLE).length) return '';
  const joined = names.length === 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

export function ruleLines(draft: OwnerListingDraft): RuleLine[] {
  const living = livingAsks(draft);
  const food = allowed(draft.nonVeg, 'Non-veg cooking is fine', 'No non-veg cooking');
  if (living.pg) {
    const gate = clockTime(draft.gateClosesAt);
    return [
      ...(gate ? [{ kind: 'time' as const, text: `Gate closes at ${gate}` }] : []),
      ...allowed(draft.guests, 'Overnight visitors are fine', 'No overnight visitors'),
      ...food,
      ...spanLines(draft.pgLockInDays, draft.pgNoticeDays, 'day'),
    ];
  }
  const who = living.flatmates ? '' : whoLine(draft.tenants);
  return [
    ...(who ? [{ kind: 'allowed' as const, text: who }] : []),
    ...food,
    ...allowed(draft.pets, 'Pets are fine', 'No pets'),
    ...spanLines(draft.lockInMonths, draft.noticeMonths, 'month'),
  ];
}
