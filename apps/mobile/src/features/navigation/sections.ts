/**
 * The app's three sections, each with its own tab bar (DESIGN.md,
 * Navigation): Properties, Materials and Services.
 *
 * Each section is a separate native tab navigator in the root stack, so
 * switching section swaps the whole tab bar rather than hiding tabs inside
 * one bar (react-native-screens remounts a tab bar whose tabs change, and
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
 * Where the bell opens the inbox. `/notifications` is in the Properties tabs
 * alone, so from Materials or Services it would switch the person's section;
 * those open the copy in their own Account tab.
 */
export function notificationsPath(section: SectionId): '/notifications' | `/(${SectionId})/(account)/inbox` {
  return section === 'properties' ? '/notifications' : `/(${section})/(account)/inbox`;
}

/** Tabs whose screens are not built yet (App Review 2.1). Build one, then take its name out. */
const UNBUILT_TABS: ReadonlySet<string> = new Set(['(categories)', '(find)', '(interests)']);

/**
 * Whether a section tab is shown. While materials take enquiries there is no
 * Cart and no Orders. A hidden tab's routes can't be opened, so gate any link
 * to them on this too, and keep shared routes opened from outside their section
 * out of hidden groups: expo-router may resolve them there (why a pro's profile
 * lives in `(pros)` alone).
 */
export function isTabShown(name: string, state: { isOrdering: boolean }): boolean {
  if (UNBUILT_TABS.has(name)) return false;
  return state.isOrdering || (name !== '(cart)' && name !== '(orders)');
}
