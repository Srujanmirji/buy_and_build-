import { MATERIALS_ORDERING } from '../../shared/lib/materials-ordering';
/**
 * The footer's link columns, as data — one set for every page.
 *
 * Each link goes somewhere that exists and does what it says. The footer used
 * to carry 81 route-specific links, many to filters and categories the site
 * never had (`?brand=ultratech`, loans, valuation, Hyderabad localities), and
 * promised 24/7 support, NABL testing and a toll-free line that were not real.
 */
export interface FooterLink {
  label: string;
  to: string;
  /** Shown only while Premium is switched on. */
  isPremium?: boolean;
}

export interface FooterColumn {
  title: string;
  links: FooterLink[];
}

export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: 'Property',
    links: [
      { label: 'Buy', to: '/properties' },
      { label: 'Rent', to: '/properties?tab=rent' },
      { label: 'Plots and land', to: '/properties?tab=plots' },
      { label: 'Commercial', to: '/properties?tab=commercial' },
      { label: 'List a property free', to: '/seller' },
    ],
  },
  {
    title: 'Materials',
    links: [
      { label: 'Browse materials', to: '/materials' },
      // The cart is hidden while materials take enquiries instead of orders.
      ...(MATERIALS_ORDERING ? [{ label: 'Your cart', to: '/checkout' }] : []),
      { label: 'Sell on Buy N Build', to: '/seller' },
    ],
  },
  {
    title: 'Services',
    links: [
      { label: 'Find a trade', to: '/services' },
      { label: 'List your business free', to: '/services/list-your-business' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Contact', to: '/contact' },
      { label: 'Help and support', to: '/support' },
      { label: 'Premium', to: '/premium', isPremium: true },
    ],
  },
];
