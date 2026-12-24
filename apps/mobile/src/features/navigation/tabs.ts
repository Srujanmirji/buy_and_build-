import type { IconName } from '../ui/Icon';
import { isTabShown, type SectionId } from './sections.ts';

/** True puts back the phone's own tab bar (SectionTabsNative), so the owner can still choose. */
export const USE_SYSTEM_TAB_BAR: boolean = false;

export interface SectionTab {
  /** The route group the tab's stack lives in. */
  name: string;
  label: string;
  icon: IconName;
  /** The tab's first screen. */
  href: string;
  /** Drawn as the navy tile beside the bar. */
  isTile?: boolean;
}

/** Each section's tabs, in the order the design draws them. */
const SECTION_TABS: Record<SectionId, readonly SectionTab[]> = {
  properties: [
    { name: '(home)', label: 'Home', icon: 'home', href: '/(properties)/(home)' },
    { name: '(search)', label: 'Search', icon: 'search', href: '/(properties)/(search)/properties' },
    { name: '(saved)', label: 'Saved', icon: 'heart', href: '/(properties)/(saved)/saved' },
    { name: '(account)', label: 'Account', icon: 'user', href: '/(properties)/(account)/account' },
    { name: '(sell)', label: 'Sell', icon: 'tag', href: '/(properties)/(sell)/sell', isTile: true },
  ],
  materials: [
    { name: '(shop)', label: 'Home', icon: 'home', href: '/(materials)/(shop)/materials' },
    { name: '(categories)', label: 'Categories', icon: 'grid', href: '/(materials)/(categories)/categories' },
    { name: '(cart)', label: 'Cart', icon: 'shop', href: '/(materials)/(cart)/cart' },
    { name: '(orders)', label: 'Orders', icon: 'box', href: '/(materials)/(orders)/orders' },
    { name: '(account)', label: 'Account', icon: 'user', href: '/(materials)/(account)/account' },
    { name: '(find)', label: 'Search', icon: 'search', href: '/(materials)/(find)/material-search', isTile: true },
  ],
  services: [
    { name: '(pros)', label: 'Home', icon: 'home', href: '/(services)/(pros)/services' },
    { name: '(find)', label: 'Search', icon: 'search', href: '/(services)/(find)/services/search' },
    { name: '(account)', label: 'Account', icon: 'user', href: '/(services)/(account)/account' },
    { name: '(interests)', label: 'Interests', icon: 'heart', href: '/(services)/(interests)/interests', isTile: true },
  ],
};

export function visibleTabs(section: SectionId, state: { isOrdering: boolean }): SectionTab[] {
  // ponytail: with ordering on, Materials' five tabs leave no room for a tile on a small phone, so
  // its Search tab goes (the home's search pill stays). Revisit when ordering is switched on.
  const isCrowded = section === 'materials' && state.isOrdering;
  return SECTION_TABS[section].filter((tab) => isTabShown(tab.name, state) && !(isCrowded && tab.isTile));
}
