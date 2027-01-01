import type { IconName } from '../ui/Icon';
import { isTabShown, type SectionId } from './sections.ts';

/** True puts back the phone's own tab bar (SectionTabsNative), so the owner can still choose. */
export const USE_SYSTEM_TAB_BAR: boolean = false;

export interface SectionTab {
  /** The route group the tab's stack lives in. */
  name: string;
  label: string;
  /** What a screen reader says in place of the label. */
  spoken?: string;
  icon: IconName;
  /** The tab's first screen. */
  href: string;
  /** Gives up its place when the bar is full: Materials with ordering on. */
  isSpare?: boolean;
}

/** Each section's tabs, in the order the design draws them. */
/** What a screen reader says for a tab: "Your list, 3 items". */
export function spokenTab({ label, spoken = label }: Pick<SectionTab, 'label' | 'spoken'>, badge: number): string {
  return badge > 0 ? `${spoken}, ${badge} ${badge === 1 ? 'item' : 'items'}` : spoken;
}

const SECTION_TABS: Record<SectionId, readonly SectionTab[]> = {
  properties: [
    { name: '(home)', label: 'Home', icon: 'home', href: '/(properties)/(home)' },
    { name: '(search)', label: 'Search', icon: 'search', href: '/(properties)/(search)/properties' },
    { name: '(sell)', label: 'Sell', icon: 'plus', href: '/(properties)/(sell)/sell' },
    { name: '(saved)', label: 'Saved', icon: 'heart', href: '/(properties)/(saved)/saved' },
    { name: '(account)', label: 'You', icon: 'user', href: '/(properties)/(account)/account' },
  ],
  materials: [
    { name: '(shop)', label: 'Shop', icon: 'shop', href: '/(materials)/(shop)/materials' },
    { name: '(categories)', label: 'Groups', icon: 'grid', href: '/(materials)/(categories)/categories' },
    { name: '(cart)', label: 'Basket', icon: 'lorry', href: '/(materials)/(cart)/cart' },
    { name: '(orders)', label: 'Orders', icon: 'receipt', href: '/(materials)/(orders)/orders' },
    { name: '(find)', label: 'Search', icon: 'search', href: '/(materials)/(find)/material-search', isSpare: true },
    // While materials take enquiries: where Basket is once they can be ordered.
    { name: '(list)', label: 'List', spoken: 'Your list', icon: 'list', href: '/(materials)/(list)/material-list' },
    { name: '(account)', label: 'You', icon: 'user', href: '/(materials)/(account)/account' },
  ],
  services: [
    { name: '(pros)', label: 'Services', icon: 'wrench', href: '/(services)/(pros)/services' },
    { name: '(find)', label: 'Search', icon: 'search', href: '/(services)/(find)/services/search' },
    { name: '(interests)', label: 'Interests', icon: 'message', href: '/(services)/(interests)/interests' },
    { name: '(account)', label: 'You', icon: 'user', href: '/(services)/(account)/account' },
  ],
};

export function visibleTabs(section: SectionId, state: { isOrdering: boolean }): SectionTab[] {
  // ponytail: with ordering on, Materials would have six tabs, which a small phone has no room for, so
  // its Search tab goes (the home's search pill stays). Revisit when ordering is switched on.
  const isCrowded = section === 'materials' && state.isOrdering;
  return SECTION_TABS[section].filter((tab) => isTabShown(tab.name, state) && !(isCrowded && tab.isSpare));
}
