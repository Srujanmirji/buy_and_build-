import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  savedSearchLabel,
  savedSearchParts,
  searchFromParam,
  shortLabel,
  searchFromWebUrl,
  searchParam,
  MAX_SAVED_URL,
  isSameSearch,
  isSavedAs,
  savedUrl,
  urlToSave,
  webSearchUrl,
} from './savedSearch.ts';
import {
  COMMERCIAL_TYPES,
  EMPTY_FILTERS,
  PLOT_TYPES,
  searchParams,
  type SearchFilters,
} from './searchFilters.ts';
import { fromRouteParams, toRouteParams } from './searchRoute.ts';

const twoBhkInHubballi = {
  ...EMPTY_FILTERS,
  city: 'Hubballi',
  q: 'near park',
  propertyTypes: ['apartment' as const],
  bedrooms: ['2', '3'],
  budget: '10k-25k',
  furnishing: ['semi_furnished' as const],
  isOwnerOnly: true,
  posted: ['verified_owner' as const, 'bnb_agent' as const],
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

test('several types stay in the card, in its words', () => {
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

test('a plot or independent-house search saved in the app keeps its type', () => {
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

test('an address saved with its marks as typed is still the same search', () => {
  const here = webSearchUrl('sale', { ...EMPTY_FILTERS, q: "Teacher's Colony (East)" });
  const asTyped = here.replaceAll('%27', "'").replaceAll('%28', '(').replaceAll('%29', ')');
  assert.notEqual(asTyped, here);
  assert.equal(isSameSearch(asTyped, here), true);
});

/** The server's own check (saved-searches.service.ts). */
const SERVER_PATTERN = /^\/properties\/[A-Za-z0-9/_?=&,.%+-]*$/;
type Purpose = Parameters<typeof webSearchUrl>[0];
const HOMES = [
  'apartment',
  'villa',
  'independent_house',
  'duplex',
  'penthouse',
  'builder_floor',
  'serviced_apartment',
  'farmhouse',
  'other_residential',
] as const;
const search = (patch: Partial<SearchFilters>): SearchFilters => ({ ...EMPTY_FILTERS, ...patch });
const CASES: [Purpose, SearchFilters][] = [
  ...(['sale', 'rent'] as const).flatMap((purpose) => [
    [purpose, EMPTY_FILTERS] as [Purpose, SearchFilters],
    ...[...HOMES, ...PLOT_TYPES, ...COMMERCIAL_TYPES].map((type): [Purpose, SearchFilters] => [
      purpose,
      search({ propertyTypes: [type] }),
    ]),
    ...[
      search({ propertyTypes: ['apartment', 'duplex'] }),
      search({ propertyTypes: ['apartment', 'plot'] }),
      search({ propertyTypes: ['commercial_office', 'warehouse'] }),
      search({ propertyTypes: [...PLOT_TYPES] }),
      search({ propertyTypes: [...COMMERCIAL_TYPES] }),
      search({ propertyTypes: [...HOMES] }),
      search({ furnishing: ['unfurnished'] }),
      search({ furnishing: ['unfurnished', 'semi_furnished'] }),
      search({ furnishing: ['unfurnished', 'semi_furnished', 'fully_furnished'] }),
      search({ isOwnershipChecked: true }),
      search({ posted: ['owner'] }),
      search({ posted: ['verified_owner'] }),
      search({ posted: ['bnb_agent'] }),
      search({ posted: ['any_agent'] }),
      search({ posted: ['verified_owner', 'bnb_agent'] }),
      search({ posted: ['verified_owner'], isOwnershipChecked: true }),
      search({ isOwnerOnly: true }),
      search({ amenities: ['gym', 'lift'] }),
      search({ amenities: ['gym', 'lift'], isAnyAmenity: true }),
      search({ q: "St. Mary's (Phase 1)! *~" }),
    ].map((filters): [Purpose, SearchFilters] => [purpose, filters]),
  ]),
  ['rent', search({ propertyTypes: ['pg'] })],
  ['sale', search({ propertyTypes: ['pg'] })],
  ['rent', search({ propertyTypes: ['pg'], sharing: ['1'] })],
  ['rent', search({ propertyTypes: ['pg'], sharing: ['1', '2'] })],
  ['sale', search({ isReraOnly: true })],
  ['sale', search({ propertyTypes: ['plot'], isReraOnly: true })],
  ['sale', search({ ownership: ['freehold'] })],
  ['sale', search({ ownership: ['freehold', 'leasehold'] })],
];
const sorted = ({ propertyTypes, furnishing, ...rest }: SearchFilters) => ({
  ...rest,
  propertyTypes: [...propertyTypes].sort(),
  furnishing: [...furnishing].sort(),
});

test('every kind of search comes back whole from its address, which the server takes', () => {
  for (const [purpose, filters] of CASES) {
    const url = webSearchUrl(purpose, filters);
    assert.match(url, SERVER_PATTERN);
    assert.ok(url.length <= MAX_SAVED_URL, url);
    const back = searchFromWebUrl(url);
    assert.ok(back);
    assert.equal(back.purpose, purpose, url);
    assert.deepEqual(sorted(back.filters), sorted(filters), url);
    // The app's own route keeps it too.
    assert.deepEqual(fromRouteParams(toRouteParams(purpose, filters)), { purpose, filters });
    // Saved now, its label never makes it look like an older, shorter address.
    const label = shortLabel(savedSearchLabel(purpose, filters));
    assert.equal(isSavedAs({ label, url }, url), true, label);
  }
});

test('two different searches are never the same one', () => {
  CASES.forEach(([purpose, filters], at) => {
    CASES.slice(at + 1).forEach(([otherPurpose, other]) => {
      const [one, two] = [webSearchUrl(purpose, filters), webSearchUrl(otherPurpose, other)];
      assert.equal(isSameSearch(one, two), false, `${one} ${two}`);
    });
  });
});

test('a well-filled search fits the address the server keeps, and its label still matches it', () => {
  const full = search({
    city: 'Hubballi',
    q: "near St. Mary's school",
    propertyTypes: ['apartment', 'builder_floor', 'villa', 'duplex'],
    bedrooms: ['2', '3'],
    budget: '1cr-2.5cr',
    furnishing: ['semi_furnished', 'fully_furnished'],
    posted: ['verified_owner', 'bnb_agent'],
    isOwnershipChecked: true,
    hasPhotosOnly: true,
    isReraOnly: true,
    ownership: ['freehold'],
    bathrooms: '2',
    minArea: '1000',
    maxArea: '2000',
    facing: ['east', 'north_east'],
    parking: 'four_wheeler',
    possession: 'ready',
    amenities: ['lift', 'gym', 'security'],
    isAnyAmenity: true,
  });
  const url = webSearchUrl('sale', full);
  assert.ok(url.length <= MAX_SAVED_URL, String(url.length));
  assert.match(url, SERVER_PATTERN);
  const label = shortLabel(savedSearchLabel('sale', full));
  assert.match(label, / more$/);
  assert.equal(isSavedAs({ label, url }, url), true);
});

test('the website’s own filters open whole', () => {
  const opened = (query: string) => searchFromWebUrl(`/properties/search?${query}`)?.filters;
  assert.deepEqual(opened('tab=rent&type=independent_house')?.propertyTypes, ['independent_house']);
  assert.deepEqual(opened('tab=commercial&type=warehouse')?.propertyTypes, ['warehouse']);
  // A type the tab does not offer is ignored, as there.
  assert.deepEqual(opened('tab=commercial&type=villa')?.propertyTypes, COMMERCIAL_TYPES);
  assert.deepEqual(opened('tab=buy&posted=verified_owner')?.posted, ['verified_owner']);
  assert.equal(opened('tab=buy&verified=1')?.isOwnershipChecked, true);
  assert.deepEqual(opened('tab=buy&verified=1')?.posted, []);
  // `agent` is its old word.
  assert.deepEqual(opened('tab=buy&posted=agent')?.posted, ['any_agent']);
  assert.deepEqual(opened('tab=buy&posted=verified_owner,agent,bnb_agent')?.posted, [
    'verified_owner',
    'bnb_agent',
  ]);
});

test('an address is compared by what it asks, not how it is written', () => {
  const here = webSearchUrl('sale', search({ q: 'near park', bedrooms: ['2', '3'] }));
  assert.ok(isSameSearch('/properties/search?q=near+park&bhk=3,2&tab=buy&type=', here));
  assert.ok(!isSameSearch('/properties/search?q=near+park&bhk=3,2&tab=buy&new=1', here));
  // The website leaves the tab out on Buy, and adds its layout and page.
  assert.ok(isSameSearch('/properties/search?q=near+park&bhk=2,3&view=list&page=2', here));
  assert.ok(!isSameSearch('/properties/search?q=near+park&bhk=2,3&tab=rent', here));
  assert.equal(
    webSearchUrl('sale', search({ propertyTypes: ['duplex', 'apartment'] })),
    webSearchUrl('sale', search({ propertyTypes: ['apartment', 'duplex'] })),
  );
});

/** Rows as the app saved them before its address named every type. */
const OLD = '/properties/search?tab=buy&city=Hubballi';
const oldRow = (words: string, url = OLD) => ({ label: `For sale in Hubballi${words}`, url });
const inHubballi = (patch: Partial<SearchFilters>) =>
  webSearchUrl('sale', search({ city: 'Hubballi', ...patch }));

test('an older saved search gets its types and furnishing back from its label', () => {
  const duplex = oldRow(' · Duplex');
  assert.ok(isSavedAs(duplex, inHubballi({ propertyTypes: ['duplex'] })));
  assert.ok(!isSavedAs(duplex, inHubballi({})));
  assert.ok(!isSavedAs(duplex, inHubballi({ propertyTypes: ['penthouse'] })));
  assert.deepEqual(searchFromWebUrl(savedUrl(duplex) ?? '')?.filters.propertyTypes, ['duplex']);
  assert.ok(
    isSavedAs(
      oldRow(' · Duplex, Villa or independent house · Unfurnished, Semi-furnished'),
      inHubballi({
        propertyTypes: ['villa', 'duplex'],
        furnishing: ['semi_furnished', 'unfurnished'],
      }),
    ),
  );
  assert.ok(
    isSavedAs(
      oldRow(' · Warehouse', '/properties/search?tab=commercial&city=Hubballi'),
      inHubballi({ propertyTypes: ['warehouse'] }),
    ),
  );
  // Every commercial type is the tab itself, so nothing was lost.
  assert.ok(
    isSavedAs(
      oldRow(' · 6 property types', '/properties/search?tab=commercial&city=Hubballi'),
      inHubballi({ propertyTypes: COMMERCIAL_TYPES }),
    ),
  );
});

test('an older saved search that only counted what it asked matches nothing', () => {
  for (const words of [' · 3 property types', ' · 2 more']) {
    assert.equal(savedUrl(oldRow(words)), null);
    assert.ok(!isSavedAs(oldRow(words), inHubballi({})));
  }
  assert.equal(
    savedUrl(oldRow(' · 3 property types', '/properties/search?tab=commercial&city=Hubballi')),
    null,
  );
});

test('a type typed as words is not a type', () => {
  const q = 'near, Duplex · Villa';
  const typed = inHubballi({ q });
  const row = { label: savedSearchLabel('sale', search({ city: 'Hubballi', q })), url: typed };
  assert.equal(savedUrl(row), typed);
  assert.ok(isSavedAs(row, typed));
});

test('saving every home does not replace an older Duplex search at the same address', () => {
  const every = inHubballi({});
  const duplex = oldRow(' · Duplex');
  const address = urlToSave(every, [duplex]);
  assert.notEqual(address, duplex.url);
  assert.match(address, SERVER_PATTERN);
  const saved = { label: 'For sale in Hubballi', url: address };
  assert.ok(isSavedAs(saved, every));
  assert.ok(!isSavedAs(saved, inHubballi({ propertyTypes: ['duplex'] })));
  // Nothing in the way, or only itself: the plain address.
  assert.equal(urlToSave(every, []), every);
  assert.equal(urlToSave(every, [{ label: 'For sale in Hubballi', url: every }]), every);
});

test('the alert asks the server for the same filters', () => {
  const params = (purpose: Purpose, patch: Partial<SearchFilters>) =>
    searchParams(purpose, search(patch));
  assert.deepEqual(
    params('sale', {
      isReraOnly: true,
      ownership: ['freehold', 'leasehold'],
      amenities: ['lift', 'gym'],
      isAnyAmenity: true,
      posted: ['any_agent', 'owner'],
      isOwnershipChecked: true,
      sharing: ['2'],
    }),
    {
      purpose: 'sale',
      postedBy: 'owner_unverified,agent',
      verified: 'true',
      reraApproved: 'true',
      ownership: 'freehold,leasehold',
      amenities: 'lift,gym',
      amenitiesMatch: 'any',
    },
  );
  assert.equal(params('rent', { propertyTypes: ['pg'], sharing: ['1', '2'] }).sharing, '1,2');
  assert.ok(!('reraApproved' in params('rent', { isReraOnly: true })));
  assert.ok('reraApproved' in params('sale', { propertyTypes: ['plot'], isReraOnly: true }));
  assert.ok(!('ownership' in params('sale', { propertyTypes: ['plot'], ownership: ['freehold'] })));
  // Any of one amenity is all of it.
  assert.ok(!('amenitiesMatch' in params('sale', { amenities: ['lift'], isAnyAmenity: true })));
});
