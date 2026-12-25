import { scrubContactDetails } from '@buybuild/contracts/contact-details';
import type { ProviderInterestSummary, PublicProvider } from '@buybuild/contracts/types';
import { isThisWeek } from '../../lib/dayWords.ts';
import { workChoices } from './workNeeded.ts';

/**
 * The words of the owner's "Interest in your business". The service and the
 * area were typed by a customer, who the owner is never told about, so a way
 * to reach someone typed into either is taken out.
 */

/** The work a customer asked for, in the words they chose it by, and its trade for the picture. */
export function workAsked(
  service: string,
  business: Pick<PublicProvider, 'category' | 'alsoCategories'>,
): { label: string; trade: string } {
  const choice = workChoices(business).find((each) => each.sent === service);
  return choice
    ? { label: choice.label, trade: choice.trade }
    : { label: scrubContactDetails(service), trade: business.category };
}

export const areaName = (name: string): string => scrubContactDetails(name);

export const people = (count: number): string => `${count} ${count === 1 ? 'person' : 'people'}`;

/** How long an area's bar is, in percent of the busiest one. */
export function areaShare(count: number, areas: ProviderInterestSummary['areas']): number {
  const most = Math.max(1, ...areas.map((area) => area.count));
  return Math.round((count / most) * 100);
}

/** The server sends the last 30 days, newest first. */
export const askedThisWeek = (
  recent: ProviderInterestSummary['recent'],
  now: Date,
): ProviderInterestSummary['recent'] => recent.filter((item) => isThisWeek(item.createdAt, now));

export const hasNoInterest = (summary: ProviderInterestSummary): boolean =>
  summary.thisMonth === 0 && summary.lastMonth === 0;
