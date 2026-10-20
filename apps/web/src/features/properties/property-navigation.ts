import { propertyUrl } from './property-search';

export const PROPERTY_NAV = [
  'For Buyers',
  'For Tenants',
  'For Owners',
  'For Dealers / Builders',
  'Insights',
];
export const BUYER_CATEGORIES = [
  'Buy a Home',
  'Land / Plot',
  'Commercial',
  'Popular Areas',
  'Insights',
  'Articles & News',
];

interface NavLink {
  label: string;
  href: string;
}

interface NavContent {
  title: string;
  links: NavLink[];
  popular: NavLink[];
}

export function navigationContent(section: string, category: string, city: string): NavContent {
  const search = (label: string, values: Record<string, string> = {}) => ({
    label,
    href: propertyUrl(city, values),
  });
  const link = (label: string, href: string) => ({ label, href });
  const guides = [
    link('Locality guides', propertyUrl(city) + '#localities'),
    link('Browse by city and locality', '/properties/in'),
    link('Legal information', '/terms'),
    link('Help with property listings', '/support'),
  ];
  if (section === 'For Owners')
    return {
      title: 'Your property, your workspace',
      links: [
        link('Post Property', '/seller'),
        link('Manage Listings', '/seller'),
        link('View Enquiries', '/seller'),
        link('Seller Dashboard', '/seller'),
      ],
      popular: [link('Account and membership', '/account'), link('Verification help', '/support')],
    };
  if (section === 'For Dealers / Builders')
    return {
      title: 'Grow your property business',
      links: [
        link('Agent Registration', '/agent'),
        link('Builder Registration', '/seller'),
        link('Manage Properties', '/agent/listings'),
        link('Seller Dashboard', '/seller'),
        link('Account and Subscription', '/account'),
      ],
      popular: [
        link('Agent workspace', '/agent/dashboard'),
        link('Listing verification help', '/support'),
      ],
    };
  if (
    section === 'Insights' ||
    (section === 'For Buyers' && ['Insights', 'Articles & News'].includes(category))
  )
    return { title: 'Make your next move informed', links: guides, popular: [] };
  if (section === 'For Tenants')
    return {
      title: `Homes to rent in ${city}`,
      links: [
        search('Rent Apartments', { tab: 'rent', type: 'apartment' }),
        search('Independent Houses', { tab: 'rent', type: 'villa' }),
        search('Furnished Homes', { tab: 'rent', furnishing: 'fully_furnished' }),
        search('Available now', { tab: 'rent', available: 'now' }),
      ],
      popular: [
        search(`Rental properties in ${city}`, { tab: 'rent' }),
        search(`Owner-listed rentals in ${city}`, { tab: 'rent', owner: '1' }),
        search(`Verified rentals in ${city}`, { tab: 'rent', verified: '1' }),
      ],
    };
  if (category === 'Popular Areas')
    return {
      title: `Explore ${city}`,
      links: [
        link(`Localities in ${city}`, propertyUrl(city) + '#localities'),
        link('Explore Indian cities', '/properties#cities'),
        link('Browse by city and locality', '/properties/in'),
      ],
      popular: [
        search(`Property in ${city}`),
        search(`Owner-listed properties in ${city}`, { owner: '1' }),
      ],
    };
  const categoryLinks =
    category === 'Land / Plot'
      ? [search('Residential Plots', { tab: 'plots' })]
      : category === 'Commercial'
        ? [search('Buy Commercial Property', { tab: 'commercial' })]
        : [
            search('Flats / Apartments', { type: 'apartment' }),
            search('Independent Houses / Villas', { type: 'villa' }),
            search('Residential Plots', { tab: 'plots' }),
            search('Commercial Property', { tab: 'commercial' }),
          ];
  return {
    title: `Property types in ${city}`,
    links: categoryLinks,
    popular: [
      search(`Property in ${city}`),
      search(`Verified properties in ${city}`, { verified: '1' }),
      search(`Ready-to-move homes in ${city}`, { possession: 'ready' }),
      search(`Under-construction homes in ${city}`, { possession: 'under_construction' }),
      search(`Homes above ₹2.5 Cr in ${city}`, { budget: '2.5cr-plus' }),
      search(`Homes under ₹50 Lac in ${city}`, { budget: 'under-50l' }),
      search(`Owner-listed properties in ${city}`, { owner: '1' }),
    ],
  };
}
