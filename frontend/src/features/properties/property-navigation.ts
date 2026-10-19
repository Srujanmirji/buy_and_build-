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

export function navigationContent(section: string, category: string, city: string) {
  const search = (label: string, values: Record<string, string> = {}) => ({
    label,
    href: propertyUrl(city, values),
  });
  const link = (label: string, href: string) => ({ label, href });
  const guides = [
    link('Locality guides', propertyUrl(city) + '#localities'),
    link('Property guides', propertyUrl(city) + '#insights'),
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
        search('Rent Apartments', { intent: 'rent', category: 'Apartment' }),
        search('Independent Houses', { intent: 'rent', category: 'Villa' }),
        search('Furnished Homes', { intent: 'rent', furnished: '1' }),
        link(
          'Popular Rental Locations',
          '/properties?' + new URLSearchParams({ city, intent: 'rent' }) + '#localities',
        ),
      ],
      popular: [
        search(`Rental properties in ${city}`, { intent: 'rent' }),
        search(`Owner-listed rentals in ${city}`, { intent: 'rent', owner: '1' }),
        search(`Verified rentals in ${city}`, { intent: 'rent', verified: '1' }),
      ],
    };
  if (category === 'Popular Areas')
    return {
      title: `Explore ${city}`,
      links: [
        link(`Localities in ${city}`, propertyUrl(city) + '#localities'),
        link('Explore Indian cities', '/properties#cities'),
      ],
      popular: [
        search(`Property in ${city}`),
        search(`Owner-listed properties in ${city}`, { owner: '1' }),
      ],
    };
  const categoryLinks =
    category === 'Land / Plot'
      ? [search('Residential Plots', { intent: 'plots' })]
      : category === 'Commercial'
        ? [
            search('Buy Commercial Property', { intent: 'buy', category: 'Commercial' }),
            search('Rent Commercial Property', { intent: 'rent', category: 'Commercial' }),
          ]
        : [
            search('Flats / Apartments', { category: 'Apartment' }),
            search('Independent Houses / Villas', { category: 'Villa' }),
            search('Residential Plots', { intent: 'plots' }),
            search('Commercial Property', { intent: 'commercial' }),
          ];
  return {
    title: `Property types in ${city}`,
    links: categoryLinks,
    popular: [
      search(`Property in ${city}`),
      search(`Verified properties in ${city}`, { verified: '1' }),
      search(`New residential projects in ${city}`, { intent: 'projects' }),
      search(`Ready-to-move homes in ${city}`, { possession: 'ready' }),
      search(`Luxury residences in ${city}`, { budget: 'above-5cr' }),
      search(`Affordable homes in ${city}`, { budget: 'under-50l' }),
      search(`Owner-listed properties in ${city}`, { owner: '1' }),
    ],
  };
}
