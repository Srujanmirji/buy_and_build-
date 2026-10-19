import type { PropertyListing } from './types';

export const PROPERTY_CITIES = [
  'Mumbai',
  'Bengaluru',
  'Hyderabad',
  'Pune',
  'Delhi NCR',
  'Chennai',
  'Kolkata',
  'Ahmedabad',
  'Hubballi–Dharwad',
];
export const SEARCH_TABS = [
  ['buy', 'Buy'],
  ['rent', 'Rent'],
  ['new-launch', 'New Launch'],
  ['commercial', 'Commercial'],
  ['plots', 'Plots / Land'],
  ['projects', 'Projects'],
] as const;
export const BUDGETS = [
  { id: 'under-50l', label: 'Under ₹50 Lakh', min: 0, max: 500000000 },
  { id: '50l-1cr', label: '₹50 Lakh – ₹1 Crore', min: 500000000, max: 1000000000 },
  { id: '1cr-2cr', label: '₹1 Crore – ₹2 Crore', min: 1000000000, max: 2000000000 },
  { id: '2cr-5cr', label: '₹2 Crore – ₹5 Crore', min: 2000000000, max: 5000000000 },
  { id: 'above-5cr', label: 'Above ₹5 Crore', min: 5000000000, max: Infinity },
] as const;
export const RENT_BUDGETS = [
  { id: 'under-10k', label: 'Under ₹10,000 / month', min: 0, max: 1000000 },
  { id: '10k-15k', label: '₹10,000 – ₹15,000 / month', min: 1000000, max: 1500000 },
  { id: '15k-25k', label: '₹15,000 – ₹25,000 / month', min: 1500000, max: 2500000 },
  { id: 'above-25k', label: 'Above ₹25,000 / month', min: 2500000, max: Infinity },
] as const;

export function propertyUrl(city: string, values: Record<string, string> = {}): string {
  return `/properties?${new URLSearchParams({ city, ...values })}`;
}

export function searchIntent(params: URLSearchParams): string {
  const intent = params.get('intent') || params.get('type') || 'buy';
  return SEARCH_TABS.some(([id]) => id === intent) ? intent : 'buy';
}

export function propertyCategory(params: URLSearchParams): string {
  const aliases: Record<string, string> = {
    flat: 'Apartment',
    flats: 'Apartment',
    apartment: 'Apartment',
    house: 'Villa',
    houses: 'Villa',
    villa: 'Villa',
    villas: 'Villa',
    plot: 'Plot',
    plots: 'Plot',
    commercial: 'Commercial',
    office: 'Commercial',
  };
  const legacyType = params.get('type') || '';
  const value =
    params.get('category') || (aliases[legacyType] ? legacyType : params.get('filter')) || '';
  return (
    aliases[value] || (['Apartment', 'Villa', 'Plot', 'Commercial'].includes(value) ? value : '')
  );
}

export function canonicalSearch(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  const popular = params.get('popular') || params.get('filter');
  next.set('intent', searchIntent(params));
  const category = propertyCategory(params);
  if (category) next.set('category', category);
  if (params.has('search') && !params.has('q')) next.set('q', params.get('search') || '');
  if (popular === 'owner') next.set('owner', '1');
  if (popular === 'verified') next.set('verified', '1');
  if (['ready_to_move', 'ready-to-move'].includes(popular || '')) next.set('possession', 'ready');
  if (['new_projects', 'new-projects'].includes(popular || '')) next.set('intent', 'projects');
  for (const key of ['type', 'filter', 'popular', 'search', 'listing']) next.delete(key);
  return next;
}

export function filterProperties(
  listings: PropertyListing[],
  params: URLSearchParams,
): PropertyListing[] {
  const intent = searchIntent(params);
  const city = params.get('city');
  const query = (params.get('q') || params.get('search') || '').trim().toLowerCase();
  const category = propertyCategory(params);
  const popular = params.get('popular') || params.get('filter');
  const budget = [...BUDGETS, ...RENT_BUDGETS].find((item) => item.id === params.get('budget'));
  const bedrooms = Number(params.get('bhk'));
  // shortcut: public fixtures have no possession, project or furnishing fields; match nothing until those fields come from the listing API.
  if (
    params.has('possession') ||
    params.get('furnished') === '1' ||
    ['new-launch', 'projects'].includes(intent) ||
    ['ready_to_move', 'ready-to-move', 'new_projects', 'new-projects', 'furnished'].includes(
      popular || '',
    )
  )
    return [];
  return listings.filter((listing) => {
    const matchesCity =
      !city ||
      listing.city === city ||
      (city === 'Hubballi–Dharwad' && listing.city === 'Hubballi');
    const matchesQuery =
      !query ||
      `${listing.title} ${listing.locality} ${listing.city}`.toLowerCase().includes(query);
    return (
      matchesCity &&
      matchesQuery &&
      (intent === 'commercial' || listing.propertyType === (intent === 'rent' ? 'Rent' : 'Buy')) &&
      (intent !== 'commercial' || listing.category === 'Commercial') &&
      (intent !== 'plots' || listing.category === 'Plot') &&
      (!category || listing.category === category) &&
      (!budget || (listing.pricePaise >= budget.min && listing.pricePaise < budget.max)) &&
      (!bedrooms ||
        (bedrooms === 4 ? (listing.bedrooms || 0) >= 4 : listing.bedrooms === bedrooms)) &&
      (!(params.get('verified') === '1' || popular === 'verified') || listing.isVerified) &&
      (!(params.get('owner') === '1' || popular === 'owner') || listing.ownerType === 'Owner')
    );
  });
}
