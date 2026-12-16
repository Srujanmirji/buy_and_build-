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
 * Whether a section tab is shown. While materials take enquiries there is no
 * Cart, and Orders is only for someone signed in, who may have ordered before.
 */
export function isTabShown(name: string, state: { isOrdering: boolean; isSignedIn: boolean }): boolean {
  if (state.isOrdering) return true;
  if (name === '(cart)') return false;
  if (name === '(orders)') return state.isSignedIn;
  return true;
}
