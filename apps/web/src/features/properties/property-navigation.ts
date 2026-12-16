import { landingUrl, propertyUrl } from './property-search';

export const PROPERTY_NAV = [
  'Buy',
  'Rent',
  'New Projects',
  'Commercial',
  'Plots / Land',
  'For Buyers',
  'For Owners',
  'For Agents / Builders',
  'Insights',
];

/** The section whose menu browses by category, with a sidebar of them. */
export const CATEGORY_SECTION = 'Buy';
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
    link('Locality guides', landingUrl(city, 'localities')),
    link('Browse by city and locality', '/properties/in'),
    link('Legal information', '/terms'),
    link('Help with property listings', '/support'),
  ];
  if (section === 'For Owners')
    return {
      title: 'Your property, your workspace',
      links: [
        link('Post Property', '/properties/post'),
        link('Manage Listings', '/account/listings'),
        link('View Enquiries', '/account/leads'),
        link('Buyer requirements', '/properties/requirements/browse'),
      ],
      popular: [link('Your account', '/account'), link('Verification help', '/support')],
    };
  if (section === 'For Buyers')
    return {
      title: 'Plan before you visit',
      links: [
        link('Home loan EMI calculator', '/properties/tools#emi'),
        link('How much home can I afford?', '/properties/tools#affordability'),
        link('Price per sq ft calculator', '/properties/tools#price-per-sqft'),
        link('Compare properties', '/properties/compare'),
        link('Post what you are looking for', '/properties/requirements/new'),
      ],
      popular: [
        link('Your shortlist', '/account/saved'),
        link('Browse by city and locality', '/properties/in'),
        search(`Verified properties in ${city}`, { verified: '1' }),
      ],
    };
  if (section === 'New Projects')
    return {
      title: `New and upcoming homes in ${city}`,
      links: [
        link('New launches', '/properties/projects?construction=upcoming'),
        link('Projects under construction', '/properties/projects?construction=under_construction'),
        link('Ready-to-move projects', '/properties/projects?construction=ready'),
      ],
      popular: [
        link('All projects', '/properties/projects'),
        link('Builders', '/properties/builders'),
        // Homes being built are also posted one by one, outside any project.
        search('Under-construction homes', { possession: 'under_construction' }),
      ],
    };
  if (section === 'Commercial')
    return {
      title: `Commercial property in ${city}`,
      links: [search('Offices, shops and warehouses', { tab: 'commercial' })],
      popular: [
        search(`Owner-listed commercial in ${city}`, { tab: 'commercial', owner: '1' }),
        search(`Verified commercial in ${city}`, { tab: 'commercial', verified: '1' }),
      ],
    };
  if (section === 'Plots / Land')
    return {
      title: `Plots and land in ${city}`,
      links: [search('Residential and farm plots', { tab: 'plots' })],
      popular: [
        search(`Owner-listed plots in ${city}`, { tab: 'plots', owner: '1' }),
        search(`Verified plots in ${city}`, { tab: 'plots', verified: '1' }),
      ],
    };
  if (section === 'For Agents / Builders')
    return {
      title: 'Grow your property business',
      links: [
        link('Agent Registration', '/agent'),
        link('Builder Registration', '/agent'),
        link('Manage Properties', '/agent/listings'),
        link('Agent Dashboard', '/agent/dashboard'),
        link('Buyer requirements', '/properties/requirements/browse'),
        link('Your account', '/account'),
      ],
      popular: [
        link('Agent workspace', '/agent/dashboard'),
        link('Listing verification help', '/support'),
      ],
    };
  if (
    section === 'Insights' ||
    (section === CATEGORY_SECTION && ['Insights', 'Articles & News'].includes(category))
  )
    return { title: 'Make your next move informed', links: guides, popular: [] };
  if (section === 'Rent')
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
        link(`Localities in ${city}`, landingUrl(city, 'localities')),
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
