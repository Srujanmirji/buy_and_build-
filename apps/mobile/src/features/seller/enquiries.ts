import type { SellerEnquiry, SellerEnquiryPage } from '@buybuild/contracts/types';
import { dayMonth, daysAgo } from '../../lib/dayWords.ts';
import { manyOf, unbroken } from '../marketplace/productWords.ts';
import { whenLabel } from '../notifications/inbox.ts';
import { groupIndian } from '../ui/numberText.ts';

export type EnquiryStatus = SellerEnquiry['status'];

export const ENQUIRY_STATUSES: readonly { id: EnquiryStatus; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'called', label: 'Called' },
  { id: 'closed', label: 'Closed' },
];

/** `?status=` from the address, or null for All. */
export const asEnquiryStatus = (value: string | string[] | undefined): EnquiryStatus | null =>
  ENQUIRY_STATUSES.find((each) => each.id === value)?.id ?? null;

/** "Today, 10:20 am", "Yesterday", "22 December". */
export function enquiryWhen(iso: string, now: Date): string {
  const days = daysAgo(iso, now);
  if (days === null) return '';
  if (days <= 0) return `Today, ${whenLabel(iso, now)}`;
  return days === 1 ? 'Yesterday' : dayMonth(iso, now);
}

/** "50 bags", or null when the buyer named no quantity. */
export function quantityWords(quantity: number | null, unit: string | null): string | null {
  if (quantity === null) return null;
  const count = groupIndian(String(quantity));
  if (unit === null) return count;
  return unbroken(`${count} ${quantity === 1 ? unit : manyOf(unit)}`);
}

export interface EnquiryAction {
  status: EnquiryStatus;
  label: string;
}

/** What can be done next. The newest new one has its own card, with room to close it outright. */
export function enquiryActions(status: EnquiryStatus, isFeature: boolean): EnquiryAction[] {
  if (status === 'closed') return [{ status: 'new', label: 'Reopen' }];
  const close: EnquiryAction = { status: 'closed', label: isFeature ? 'Close enquiry' : 'Close' };
  if (status === 'called') return [close];
  const called: EnquiryAction = { status: 'called', label: 'Mark called' };
  return [called, close];
}

/** Loaded pages as one list. One sent between two requests pushes the rest down, so a repeat is dropped. */
export function enquiryPages(pages: readonly SellerEnquiryPage[]) {
  const seen = new Set<string>();
  const items = pages
    .flatMap((page) => page.items)
    .filter((item) => !seen.has(item.id) && seen.add(item.id));
  return { items, newCount: pages.at(-1)?.newCount };
}

export function nextEnquiryPage({ page, limit, total, items }: SellerEnquiryPage) {
  return items.length > 0 && page * limit < total ? page + 1 : undefined;
}

/** The rows of one send: its products, and the first of them for a sentence that has room for one. */
export function sendSummary(rows: readonly SellerEnquiry[]) {
  const products = rows.map((row) => ({
    id: row.id,
    name: row.productName ?? 'General enquiry',
    amount: quantityWords(row.quantity, row.unit),
  }));
  const first = rows[0]?.productName ?? null;
  const about = first !== null && rows.length > 1 ? `${first} and ${rows.length - 1} more` : first;
  return { products, about };
}

/** Marking marks the whole send; where its rows still differ, the earliest step is the one left to do. */
export const sendStatus = (rows: readonly SellerEnquiry[]): EnquiryStatus =>
  ENQUIRY_STATUSES.find((each) => rows.some((row) => row.status === each.id))?.id ?? 'closed';

export function waitingWords(newCount: number | undefined): string {
  if (newCount === undefined) return 'Call buyers back with your price.';
  return newCount === 0
    ? 'Nobody is waiting for a call.'
    : `${newCount} waiting for a call with your price.`;
}

/** Whether the shop's page shows the alerts switch: only where it can be turned on, and is not. */
export const isAlertsOffered = (push: { isPushAvailable: boolean; isReady: boolean; isEnabled: boolean; hasShop: boolean }) =>
  push.isPushAvailable && push.isReady && !push.isEnabled && push.hasShop;

/** What an empty list says, which promises a notification only to a phone that will get one. */
export const emptyInboxWords = (isAlertsOn: boolean) =>
  `When a buyer near you asks about something you sell, it appears here${isAlertsOn ? ' and you get a notification' : ''}.`;

/** What an empty status filter says. New ones come from buyers; the seller marks only the others. */
export function emptyFilterWords(status: EnquiryStatus) {
  if (status === 'new') {
    return { title: 'No new enquiries', message: 'New ones appear here when a buyer asks.' };
  }
  return { title: `Nothing marked ${status}`, message: 'Enquiries move here as you mark them.' };
}

/** The server's answer to an account with no approved shop: something to explain, not a failure to try again. */
export const isNotSeller = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === 'NOT_A_SELLER';
