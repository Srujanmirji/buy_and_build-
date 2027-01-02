import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  savedSearchLabel,
  savedSearchParts,
  searchFromParam,
  searchFromWebUrl,
  searchParam,
  isSameSearch,
  webSearchUrl,
} from './savedSearch.ts';
import { COMMERCIAL_TYPES, EMPTY_FILTERS } from './searchFilters.ts';

const twoBhkInHubballi = {
  ...EMPTY_FILTERS,
  city: 'Hubballi',
  q: 'near park',
  propertyTypes: ['apartment' as const],
  bedrooms: ['2', '3'],
  budget: '10k-25k',
  furnishing: ['semi_furnished' as const],
  isOwnerOnly: true,
  isVerifiedOnly: true,
  sort: 'price_low_high' as const,
};

test('the website URL uses the website’s own keys', () => {
  assert.equal(
    webSearchUrl('rent', twoBhkInHubballi),
    '/properties/search?tab=rent&city=Hubballi&q=near%20park&budget=10k-25k&type=apartment&bhk=2%2C3' +
      '&furnishing=semi_furnished&owner=1&posted=verified_owner%2Cbnb_agent&sort=PriceLowHigh',
  );
  assert.equal(webSearchUrl('sale', EMPTY_FILTERS), '/properties/search?tab=buy');
});

test('a URL the app wrote reads back as the same search', () => {
  assert.deepEqual(searchFromWebUrl(webSearchUrl('rent', twoBhkInHubballi)), {
    purpose: 'rent',
    filters: twoBhkInHubballi,
  });
});

test('a website-saved search opens as the nearest app search', () => {
  assert.deepEqual(
    searchFromWebUrl(
      '/properties/search?tab=plots&city=Dharwad+Rural&budget=under-50l&possession=ready',
    ),
    {
      purpose: 'sale',
      filters: {
        ...EMPTY_FILTERS,
        city: 'Dharwad Rural',
        propertyTypes: ['plot', 'agricultural'],
        budget: 'under-50l',
      },
    },
  );
});

test('junk in a URL is dropped, and a non-search URL is not a search', () => {
  assert.deepEqual(
    searchFromWebUrl('/properties/search?tab=nope&bhk=2,9&budget=free&furnishing=x'),
    {
      purpose: 'sale',
      filters: { ...EMPTY_FILTERS, bedrooms: ['2'] },
    },
  );
  assert.equal(searchFromWebUrl('/properties/PROP-2026-1'), null);
});

test('the label reads as a sentence about the search', () => {
  assert.equal(
    savedSearchLabel('rent', twoBhkInHubballi),
    'To rent in Hubballi · “near park” · Apartment · 2 BHK, 3 BHK · ₹10k – 25k · Semi-furnished · Owners only · Checked by us',
  );
  assert.equal(savedSearchLabel('sale', EMPTY_FILTERS), 'For sale');
});

test('a saved search survives being a route parameter', () => {
  const url = webSearchUrl('rent', twoBhkInHubballi);
  assert.deepEqual(searchFromParam(searchParam(url)), {
    purpose: 'rent',
    filters: twoBhkInHubballi,
  });
  assert.match(searchParam(url), /^[A-Za-z0-9_-]+$/);
  assert.equal(
    searchFromParam(searchParam('/properties/search?city=ಹುಬ್ಬಳ್ಳಿ'))?.filters.city,
    'ಹುಬ್ಬಳ್ಳಿ',
  );
  assert.equal(searchFromParam(undefined), null);
  assert.equal(searchFromParam('not base64 !'), null);
});

test('a PG search keeps its tab both ways, and PG filters survive', () => {
  // The bug this guards: a PG saved on the website opened in the app as a sale search.
  const pg = {
    ...EMPTY_FILTERS,
    propertyTypes: ['pg' as const],
    pgFor: 'women' as const,
    hasMeals: true,
  };
  const url = webSearchUrl('rent', pg);
  assert.match(url, /tab=pg/);
  assert.deepEqual(searchFromWebUrl(url), { purpose: 'rent', filters: pg });
});

test('commercial for sale is the website Commercial tab; photos-only travels', () => {
  const url = webSearchUrl('sale', {
    ...EMPTY_FILTERS,
    propertyTypes: COMMERCIAL_TYPES,
    hasPhotosOnly: true,
  });
  assert.match(url, /tab=commercial/);
  assert.match(url, /photos=1/);
  assert.equal(searchFromWebUrl(url)?.purpose, 'sale');
});

test('a saved search splits into kind, place, budget and the rest, for its card', () => {
  const url = webSearchUrl('rent', twoBhkInHubballi);
  assert.deepEqual(savedSearchParts({ url, label: savedSearchLabel('rent', twoBhkInHubballi) }), {
    heading: 'To rent in Hubballi',
    kind: 'To rent',
    place: 'Hubballi',
    budget: '₹10k to ₹25k',
    details: [
      '“near park”',
      'Apartment',
      '2 BHK, 3 BHK',
      'Semi-furnished',
      'Owners only',
      'Checked by us',
    ],
    propertyType: 'apartment',
  });
});

test('several types stay in the card, though the website URL cannot carry them', () => {
  const two = { ...EMPTY_FILTERS, propertyTypes: ['apartment' as const, 'villa' as const] };
  const parts = savedSearchParts({
    url: webSearchUrl('sale', two),
    label: savedSearchLabel('sale', two),
  });
  assert.equal(parts.heading, 'For sale');
  assert.deepEqual(parts.details, ['Apartment, Villa or independent house']);
  assert.equal(parts.budget, null);
  assert.equal(parts.place, null);
});

test('a website-saved search takes its parts from the URL, not from its sentence', () => {
  assert.deepEqual(
    savedSearchParts({
      label: 'Homes for Sale in Dharwad',
      url: '/properties/search?tab=buy&city=Dharwad&budget=under-50l&bhk=3',
    }),
    {
      heading: 'For sale in Dharwad',
      kind: 'For sale',
      place: 'Dharwad',
      budget: 'Under ₹50 L',
      details: ['3 BHK'],
      propertyType: null,
    },
  );
});

test('a saved search this app cannot read keeps its own words', () => {
  assert.deepEqual(savedSearchParts({ label: 'New projects', url: '/projects' }), {
    heading: 'New projects',
    kind: null,
    place: null,
    budget: null,
    details: [],
    propertyType: null,
  });
});

test('a plot or independent-house search saved in the app keeps its type, though the website URL drops it', () => {
  const cases = [
    ['sale', 'plot'],
    ['rent', 'independent_house'],
  ] as const;
  for (const [purpose, type] of cases) {
    const filters = { ...EMPTY_FILTERS, city: 'Dharwad', propertyTypes: [type] };
    const parts = savedSearchParts({
      url: webSearchUrl(purpose, filters),
      label: savedSearchLabel(purpose, filters),
    });
    assert.equal(parts.propertyType, type);
  }
});

test('a PG search is worded, with who it is for, meals and photos', () => {
  const pg = { ...EMPTY_FILTERS, city: 'Dharwad', propertyTypes: ['pg' as const] };
  const women = { ...pg, pgFor: 'women' as const, hasMeals: true, hasPhotosOnly: true };
  assert.equal(savedSearchLabel('rent', pg), 'To rent in Dharwad · PG');
  assert.equal(
    savedSearchLabel('rent', { ...pg, pgFor: 'men' }),
    'To rent in Dharwad · PG for men',
  );
  assert.equal(
    savedSearchLabel('rent', women),
    'To rent in Dharwad · PG for women · Meals included · With photos',
  );
  const url = webSearchUrl('rent', women);
  assert.deepEqual(savedSearchParts({ url, label: savedSearchLabel('rent', women) }).details, [
    'PG for women',
    'Meals included',
    'With photos',
  ]);
  // Saved before PG was worded: the stored label says "pg" and nothing else.
  assert.deepEqual(savedSearchParts({ url, label: 'To rent in Dharwad · pg' }).details, [
    'PG for women',
    'Meals included',
    'With photos',
  ]);
});

test('the order facings and amenities were tapped in does not change the address', () => {
  const [facing] = [['east', 'west'] as const];
  const one = { ...EMPTY_FILTERS, facing: [...facing], amenities: ['lift', 'gym'] };
  const other = { ...EMPTY_FILTERS, facing: [...facing].reverse(), amenities: ['gym', 'lift'] };
  assert.equal(webSearchUrl('sale', one), webSearchUrl('sale', other));
});

test('a search saved on the website, in tap order, is still the same search', () => {
  const here = webSearchUrl('sale', { ...EMPTY_FILTERS, facing: ['east', 'west'] });
  const saved = here.replace('east%2Cwest', 'west%2Ceast');
  assert.notEqual(saved, here);
  assert.equal(isSameSearch(saved, here), true);
  assert.equal(isSameSearch(here, webSearchUrl('sale', EMPTY_FILTERS)), false);
});

test('a search the server stored with its marks encoded is still the same search', () => {
  const here = webSearchUrl('sale', { ...EMPTY_FILTERS, q: "Teacher's Colony (East)" });
  const stored = here.replaceAll("'", '%27').replaceAll('(', '%28').replaceAll(')', '%29');
  assert.notEqual(stored, here);
  assert.equal(isSameSearch(stored, here), true);
});
