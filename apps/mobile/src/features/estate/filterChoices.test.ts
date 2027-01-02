import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterLabels } from './filterLabels.ts';
import { dealSearch } from './deals.ts';
import { savedSearchLabel, searchFromWebUrl, shortLabel, webSearchUrl } from './savedSearch.ts';
import {
  COMMERCIAL_TYPES,
  EMPTY_FILTERS,
  PLOT_TYPES,
  activeFilterCount,
  fitting,
  savedQuery,
  searchParams,
  searchQuery,
  type SearchFilters,
} from './searchFilters.ts';
import { fromRouteParams, toRouteParams } from './searchRoute.ts';

const TODAY = new Date(2026, 11, 25);

const rent: SearchFilters = {
  ...EMPTY_FILTERS,
  bathrooms: '2',
  minArea: '1000',
  maxArea: '3000',
  minFloor: '0',
  maxFloor: '5',
  age: '5',
  facing: ['east', 'north_east'],
  parking: 'four_wheeler',
  amenities: ['lift', 'swimming_pool'],
  tenant: 'family',
  hasPets: true,
  isNonVegOk: true,
  available: '15',
};
const sale: SearchFilters = {
  ...EMPTY_FILTERS,
  bathrooms: '3',
  possession: 'ready',
  transaction: 'resale',
  age: '0',
};

test('every new filter becomes the parameter the search reads', () => {
  assert.deepEqual(searchParams('rent', rent, TODAY), {
    purpose: 'rent',
    minBathrooms: '2',
    minAreaSqft: '1000',
    maxAreaSqft: '3000',
    minFloor: '0',
    maxFloor: '5',
    maxAgeYears: '5',
    facing: 'east,north_east',
    parking: 'four_wheeler',
    amenities: 'lift,swimming_pool',
    tenant: 'family',
    pets: 'true',
    nonVeg: 'true',
    availableBy: '2027-01-09',
  });
  assert.deepEqual(searchParams('sale', sale, TODAY), {
    purpose: 'sale',
    minBathrooms: '3',
    maxAgeYears: '0',
    possession: 'ready',
    transactionType: 'resale',
  });
});

test('a filter that does not fit the kind of property is not sent, counted or kept', () => {
  const all: SearchFilters = {
    ...rent,
    possession: 'ready',
    transaction: 'resale',
    bedrooms: ['2'],
    furnishing: ['unfurnished'],
  };
  // Sale has no tenants; rent has no possession or resale.
  assert.equal(fitting('sale', all).tenant, '');
  assert.equal(fitting('sale', all).available, '');
  assert.equal(fitting('rent', all).possession, '');
  assert.equal(fitting('rent', all).transaction, '');
  const land = fitting('sale', { ...all, propertyTypes: PLOT_TYPES });
  assert.deepEqual(
    [
      land.bedrooms,
      land.furnishing,
      land.bathrooms,
      land.minFloor,
      land.age,
      land.parking,
      land.possession,
      land.amenities,
    ],
    [[], [], '', '', '', '', '', []],
  );
  assert.equal(land.minArea, '1000');
  assert.deepEqual(land.facing, ['east', 'north_east']);
  const shop = fitting('sale', {
    ...all,
    propertyTypes: COMMERCIAL_TYPES,
    amenities: ['lift', 'central_ac'],
  });
  assert.deepEqual([shop.bathrooms, shop.transaction, shop.amenities], ['', '', ['central_ac']]);
  assert.equal(shop.parking, 'four_wheeler');
  assert.equal(shop.possession, 'ready');
  const pg = fitting('rent', {
    ...all,
    propertyTypes: ['pg'],
    amenities: ['lift', 'wifi'],
    sort: 'area_low_high',
  });
  assert.deepEqual(
    [pg.minArea, pg.facing, pg.parking, pg.tenant, pg.amenities, pg.sort],
    ['', [], '', '', ['wifi'], 'recent'],
  );
});

test('a PG keeps the furnishing it always had', () => {
  const pg = {
    ...EMPTY_FILTERS,
    propertyTypes: ['pg' as const],
    furnishing: ['semi_furnished' as const],
  };
  assert.deepEqual(fitting('rent', pg).furnishing, ['semi_furnished']);
});

test('the search takes at most eight amenities', () => {
  const amenities = [
    'lift',
    'security',
    'cctv',
    'gym',
    'swimming_pool',
    'park',
    'children_play_area',
    'club_house',
    'gas_pipeline',
  ];
  assert.equal(fitting('sale', { ...EMPTY_FILTERS, amenities }).amenities.length, 8);
});

test('sorting by size asks the server for it', () => {
  assert.match(
    searchQuery('sale', { ...EMPTY_FILTERS, sort: 'area_high_low' }),
    /sort=area_high_low/,
  );
  assert.equal(fromRouteParams({ sort: 'area_low_high' }).filters.sort, 'area_low_high');
  assert.equal(
    searchFromWebUrl('/properties/search?tab=buy&sort=AreaHighLow')?.filters.sort,
    'area_high_low',
  );
});

test('the new filters survive the route and the website URL', () => {
  for (const [purpose, filters] of [
    ['rent', rent],
    ['sale', sale],
  ] as const) {
    assert.deepEqual(fromRouteParams(toRouteParams(purpose, filters)), { purpose, filters });
    assert.deepEqual(searchFromWebUrl(webSearchUrl(purpose, filters)), { purpose, filters });
  }
  // The website's own words.
  assert.match(
    webSearchUrl('rent', rent),
    /&bathrooms=2&minarea=1000&maxarea=3000&minfloor=0&maxfloor=5&age=5/,
  );
  assert.match(webSearchUrl('rent', rent), /&tenant=family&pets=1&nonveg=1&available=15/);
  assert.match(webSearchUrl('sale', sale), /&possession=ready&txn=resale/);
});

test('every filter key is present in the route, so an old value is cleared', () => {
  const params = toRouteParams('sale', EMPTY_FILTERS);
  for (const key of [
    'bathrooms',
    'minarea',
    'facing',
    'amenities',
    'tenant',
    'pets',
    'available',
  ]) {
    assert.ok(key in params && params[key] === undefined, key);
  }
});

test('junk in the new keys is dropped', () => {
  const { filters } = fromRouteParams({
    purpose: 'rent',
    bathrooms: '9',
    minarea: '123',
    facing: 'up,east',
    amenities: 'lift,helipad,lift',
    tenant: 'ghost',
    available: 'soon',
  });
  assert.deepEqual(filters, { ...EMPTY_FILTERS, facing: ['east'], amenities: ['lift'] });
});

test('land and commercial to rent open on their own website tabs and come back', () => {
  const plot = { ...EMPTY_FILTERS, propertyTypes: ['plot' as const], minArea: '1000' };
  assert.equal(webSearchUrl('sale', plot), '/properties/search?tab=plots&type=plot&minarea=1000');
  assert.deepEqual(searchFromWebUrl(webSearchUrl('sale', plot)), {
    purpose: 'sale',
    filters: plot,
  });
  const office = { ...EMPTY_FILTERS, propertyTypes: COMMERCIAL_TYPES, amenities: ['central_ac'] };
  assert.equal(
    webSearchUrl('rent', office),
    '/properties/search?tab=commercial&for=rent&amenities=central_ac',
  );
  assert.deepEqual(searchFromWebUrl(webSearchUrl('rent', office)), {
    purpose: 'rent',
    filters: office,
  });
});

test('a saved alert does not freeze the available-from date', () => {
  const query = savedQuery('rent', rent);
  assert.ok(!('availableBy' in query));
  assert.equal(query.tenant, 'family');
});

test('each new filter has a word, so the badge and the empty page know about it', () => {
  assert.deepEqual(filterLabels('rent', rent), [
    '2+ bathrooms',
    '1,000 to 3,000 sq ft',
    'Ground floor to floor 5',
    'Up to 5 years old',
    'East, North-east facing',
    'Car parking',
    'Lift, Swimming pool',
    'Family',
    'Pets allowed',
    'Non-veg OK',
    'Available within 15 days',
  ]);
  assert.deepEqual(filterLabels('sale', sale), [
    '3+ bathrooms',
    'Brand new',
    'Ready to move',
    'Resale',
  ]);
  assert.deepEqual(filterLabels('sale', { ...EMPTY_FILTERS, minFloor: '2', maxArea: '500' }), [
    'Up to 500 sq ft',
    'Floor 2 and up',
  ]);
  assert.equal(activeFilterCount(rent), 11);
});

test('the website’s sharing, RERA, ownership and any-amenity filters have words', () => {
  const pg = { ...EMPTY_FILTERS, propertyTypes: ['pg' as const], sharing: ['2', '1'] };
  assert.deepEqual(filterLabels('rent', pg), ['Single room, Twin sharing']);
  const home = {
    ...EMPTY_FILTERS,
    isReraOnly: true,
    ownership: ['freehold' as const],
    amenities: ['lift', 'gym'],
    isAnyAmenity: true,
    posted: ['verified_owner' as const],
    isOwnershipChecked: true,
  };
  assert.deepEqual(filterLabels('sale', home), [
    'Owner, Verified by Buy N Build',
    'Ownership checked',
    'RERA approved',
    'Freehold',
    'Lift or Gym',
  ]);
  assert.equal(activeFilterCount(home), 5);
});

test('a saved search label stays within what the server keeps, and says how many it left out', () => {
  const full = {
    ...rent,
    city: 'Hubballi',
    q: 'near the lake by the old bus stand',
    bedrooms: ['2', '3'],
  };
  const label = shortLabel(savedSearchLabel('rent', full));
  assert.ok(label.length <= 120, label);
  assert.match(label, / · \d+ more$/);
});

test('a fresh search clears the new filters', () => {
  assert.deepEqual(dealSearch('rent', '').filters, EMPTY_FILTERS);
});
