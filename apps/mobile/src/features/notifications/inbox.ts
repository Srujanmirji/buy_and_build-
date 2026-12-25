import { accountPath } from '../navigation/sections.ts';
import type { IconName } from '../ui/Icon';
import { formatShortDate } from '../../lib/dates.ts';

/**
 * Where a notification leads, and how the inbox groups them. Plain functions,
 * so they are tested without a renderer.
 */

/** By the start of the server's `kind`; the first that fits wins. */
const KIND_ICONS: readonly [string, IconName][] = [
  ['contact_revealed', 'phone'],
  ['enquiry_received', 'user'],
  ['material_enquiry_received', 'user'],
  ['service_update', 'user'],
  ['saved_search_', 'search'],
  ['saved_listing_', 'heart'],
  ['support_', 'message'],
  ['requirement_', 'message'],
  ['listing_', 'tag'],
  ['project_', 'tag'],
  ['order_', 'box'],
];

/** The icon on a notification's row. A newer server's new kind gets the bell. */
export function iconForKind(kind: string): IconName {
  return KIND_ICONS.find(([start]) => kind.startsWith(start))?.[1] ?? 'bell';
}

/** A screen in this app, or a page of the website for what the app does not have yet. */
export type Destination = { app: string } | { site: string };

/** The same in-app path rule the server stores links under. */
const LINK = /^\/[A-Za-z0-9/_-]*$/;

/** Website paths whose screen lives somewhere else in the app. */
const MOVED: Record<string, string> = {
  // Three sections have an Account; a link names none, so it opens the one in Properties.
  '/account': accountPath(['(properties)']),
  '/sell/listed': '/sell/listings',
  '/account/leads': '/sell/leads',
  '/account/business': '/sell/business',
  '/seller/enquiries': '/sell/enquiries',
  '/account/searches': '/saved?show=searches',
  '/properties/requirements/mine': '/requirements',
  '/properties/requirements': '/requirements/answers',
  '/properties/projects': '/projects',
  '/support': '/support',
};

/** Screens the app has, by the website path that names them. */
// A listing page is a listing code (PROP-2026-000001), so website pages such as /properties/post open the website, not a "no longer listed" screen.
const APP_SCREENS = [/^\/properties\/PROP-\d{4}-\d+$/, /^\/properties\/projects\/PRJ-\d{4}-\d+$/, /^\/order\/[A-Za-z0-9-]+$/, /^\/sell$/];

/**
 * Notifications are written once for both clients, with the website's paths.
 * Most map to a screen here; the rest (seller and agent tools) open
 * the website rather than go nowhere. Anything that is not an in-app path is
 * ignored: the server drops those, and the app does not trust that it did.
 */
export function destinationFor(link: string | null): Destination | null {
  if (link === null || !LINK.test(link) || link.startsWith('//')) return null;
  const moved = MOVED[link];
  if (moved !== undefined) return { app: moved };
  return APP_SCREENS.some((screen) => screen.test(link)) ? { app: link } : { site: link };
}

/** With ordering off the Orders tab is hidden and its screens can't open, so an order opens Your orders on the website. */
export function reachable(destination: Destination, isOrdering: boolean): Destination {
  if (isOrdering || !('app' in destination) || !destination.app.startsWith('/order/')) return destination;
  return { site: '/account/orders' };
}

/** Where a push opens when it has no link the app trusts. */
export const INBOX_PATH = '/notifications';

/**
 * Where tapping a push leads: the same mapping as tapping its row in the inbox,
 * read from the push's data, which arrives from outside the app and is checked
 * like any other link. No trusted link opens the inbox, never nowhere.
 */
export function pushDestination(data: unknown): Destination {
  const link =
    typeof data === 'object' && data !== null && 'link' in data && typeof data.link === 'string' ? data.link : null;
  return destinationFor(link) ?? { app: INBOX_PATH };
}

export interface DaySection<T> {
  title: 'Today' | 'Earlier';
  data: T[];
}

/**
 * How "Browse homes" reaches Home from wherever the inbox is open. From another
 * Properties tab it switches tabs, which a tab navigator does on `push` and
 * ignores on `dismissTo`. Home's own stack, Materials and Services must pop, or
 * a second Home would stack up.
 */
export function homeMethod(segments: readonly string[]): 'push' | 'dismissTo' {
  return segments[0] === '(properties)' && segments[1] !== '(home)' ? 'push' : 'dismissTo';
}

/** The server quotes a saved search's stored label, which joins its facts with middle dots. */
export const plainBody = (body: string) => body.replaceAll(' · ', ', ');

/** Today and Earlier (screen 20), by the phone's own calendar day. Keeps the order given. */
export function sectionsByDay<T extends { createdAt: string }>(items: T[], now: Date): DaySection<T>[] {
  const startOfToday = startOfDay(now);
  const today = items.filter((item) => new Date(item.createdAt).getTime() >= startOfToday);
  const earlier = items.filter((item) => new Date(item.createdAt).getTime() < startOfToday);
  const sections: DaySection<T>[] = [
    { title: 'Today', data: today },
    { title: 'Earlier', data: earlier },
  ];
  return sections.filter((section) => section.data.length > 0);
}

function startOfDay(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/** "3:05 pm" for today, "5 Dec 2026" before. By hand, like `formatShortDate`. */
export function whenLabel(iso: string, now: Date): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  if (at.getTime() < startOfDay(now)) return formatShortDate(iso) ?? '';
  const hour = at.getHours() % 12 || 12;
  return `${hour}:${String(at.getMinutes()).padStart(2, '0')} ${at.getHours() < 12 ? 'am' : 'pm'}`;
}
