/**
 * The app's three sections, each with its own tab bar (DESIGN.md,
 * Navigation): Properties, Materials and Services.
 *
 * Each section is a separate tab navigator in the root stack, so
 * switching section swaps the whole tab bar rather than hiding tabs inside
 * one bar (a system tab bar is remounted when its tabs change, and
 * Apple and Google both advise against tabs that come and go).
 */
export type SectionId = 'properties' | 'materials' | 'services';

export const SECTIONS: readonly { id: SectionId; label: string }[] = [
  { id: 'properties', label: 'Properties' },
  { id: 'materials', label: 'Materials' },
  { id: 'services', label: 'Services' },
];

/** Each section's Home tab. */
export const SECTION_HOME = {
  properties: '/',
  materials: '/materials',
  services: '/services',
} as const satisfies Record<SectionId, string>;

export interface SectionMove {
  method: 'push' | 'replace' | 'dismissTo';
  href: (typeof SECTION_HOME)[SectionId];
}

/**
 * How to get from one section to another.
 *
 * Properties is the root. Materials and Services open over it, so Back (and
 * Android's back gesture) returns to Properties, and moving between the two
 * replaces rather than stacks, so the history never grows past two sections.
 */
export function sectionMove(from: SectionId, to: SectionId): SectionMove | null {
  if (from === to) return null;
  if (to === 'properties') return { method: 'dismissTo', href: SECTION_HOME.properties };
  return { method: from === 'properties' ? 'push' : 'replace', href: SECTION_HOME[to] };
}

/** The section a route belongs to, from its segments: ['(materials)', '(cart)', 'cart']. */
export function sectionOf(segments: readonly string[]): SectionId | null {
  const group = segments[0];
  return SECTIONS.find((section) => group === `(${section.id})`)?.id ?? null;
}

/**
 * Account in the section you are in. '/account' alone is three screens, and
 * from sign-in, which is in no section, the router opens Materials' one.
 */
export function accountPath(segments: readonly string[]): `/(${SectionId})/(account)/account` {
  return `/(${sectionOf(segments) ?? 'properties'})/(account)/account`;
}

/**
 * Support messages in the Account tab of the section you are in, for the
 * notifications: `/support` alone is over the tabs, without their bar.
 */
export function messagesPath(segments: readonly string[]): `/(${SectionId})/(account)/my-messages` {
  return `/(${sectionOf(segments) ?? 'properties'})/(account)/my-messages`;
}

/**
 * Where the bell opens the inbox. `/notifications` is in the Properties tabs
 * alone, so from Materials or Services it would switch the person's section;
 * those open the copy in their own Account tab.
 */
export function notificationsPath(section: SectionId): '/notifications' | `/(${SectionId})/(account)/inbox` {
  return section === 'properties' ? '/notifications' : `/(${section})/(account)/inbox`;
}

/** The lists that live in another tab, and the name of their copy in the Account stack. */
const ACCOUNT_COPIES = {
  '/sell/leads': 'my-leads',
  '/sell/listings': 'my-listings',
  '/sell/enquiries': 'my-enquiries',
  '/interests': 'my-interests',
  '/support': 'my-messages',
} as const;
type OwnList = keyof typeof ACCOUNT_COPIES;

/**
 * Where to open one of a person's own lists from. Pushing `/sell/leads` from
 * Account switches to the Sell tab, and Back then ends on Sell; so Account
 * opens the copy in its own stack, and everywhere else the tab's own.
 */
export function ownListPath(
  segments: readonly string[],
  list: OwnList,
): OwnList | `/(${SectionId})/(account)/${(typeof ACCOUNT_COPIES)[OwnList]}` {
  const section = sectionOf(segments);
  return section && segments[1] === '(account)' ? `/(${section})/(account)/${ACCOUNT_COPIES[list]}` : list;
}

/**
 * How to reach a tab of `section`. On one of that section's own tabs the move is
 * between tabs, and a tab navigator ignores `dismissTo`. Properties is the root,
 * so another section opens over it, or Back would close the app. From anywhere
 * else it has to pop back.
 */
export function tabMethod(segments: readonly string[], section: SectionId): 'navigate' | 'push' | 'dismissTo' {
  const from = sectionOf(segments);
  if (from === section) return 'navigate';
  return from === 'properties' ? 'push' : 'dismissTo';
}

/**
 * Whether a section tab is shown. While materials take enquiries there is no
 * Cart and no Orders, and there is List. A hidden tab's routes can't be opened,
 * so gate any link to them on this too, and keep shared routes opened from
 * outside their section out of hidden groups: expo-router may resolve them there.
 */
export function isTabShown(name: string, state: { isOrdering: boolean }): boolean {
  if (name === '(list)') return !state.isOrdering;
  return state.isOrdering || (name !== '(cart)' && name !== '(orders)');
}
