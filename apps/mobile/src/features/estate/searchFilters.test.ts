import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_FILTERS,
  MAX_SEARCH_OFFSET,
  MAX_SEARCH_TEXT,
  activeFilterCount,
  nextSearchOffset,
  searchQuery,
  toggled,
} from './searchFilters.ts';

test('free text and city are cut to the 120 characters the API accepts', () => {
  const long = 'a'.repeat(MAX_SEARCH_TEXT + 40);
  const query = new URLSearchParams(searchQuery('sale', { ...EMPTY_FILTERS, q: long, city: long }));
  assert.equal(query.get('q'), 'a'.repeat(MAX_SEARCH_TEXT));
  assert.equal(query.get('city'), 'a'.repeat(MAX_SEARCH_TEXT));
});

test('paging stops where the API would no longer serve the offset', () => {
  assert.equal(nextSearchOffset(60), 60);
  assert.equal(nextSearchOffset(MAX_SEARCH_OFFSET), MAX_SEARCH_OFFSET);
  assert.equal(nextSearchOffset(MAX_SEARCH_OFFSET + 60), null);
  assert.equal(nextSearchOffset(null), null);
});

test('no filters asks for the purpose alone', () => {
  assert.equal(searchQuery('sale', EMPTY_FILTERS), 'purpose=sale&limit=60');
});

test('every filter becomes the parameter the API reads', () => {
  const query = searchQuery('rent', {
    ...EMPTY_FILTERS,
    city: '  Hubballi ',
    q: ' villa ',
    propertyTypes: ['apartment', 'villa'],
    bedrooms: ['2', '4'],
    budget: '10k-25k',
    furnishing: ['semi_furnished'],
    isOwnerOnly: true,
    posted: ['verified_owner' as const, 'bnb_agent' as const],
    pgFor: '',
    hasMeals: false,
    hasPhotosOnly: false,
    sort: 'price_low_high',
  });

  assert.equal(
    query,
    'purpose=rent&limit=60&city=Hubballi&q=villa&propertyType=apartment%2Cvilla&bedrooms=2%2C4' +
      '&minPricePaise=1000000&maxPricePaise=2500000&furnishing=semi_furnished&listedBy=owner' +
      '&postedBy=owner_verified%2Cbnb_verified_agent&sort=price_low_high',
  );
});

test('a later page asks from its offset; the first page sends none', () => {
  assert.equal(searchQuery('sale', EMPTY_FILTERS, 120), 'purpose=sale&limit=60&offset=120');
  assert.equal(searchQuery('sale', EMPTY_FILTERS, 0), 'purpose=sale&limit=60');
});

test('a budget from the other purpose is ignored, not misapplied', () => {
  assert.equal(
    searchQuery('sale', { ...EMPTY_FILTERS, budget: '10k-25k' }),
    'purpose=sale&limit=60',
  );
});

test('open-ended budgets send one bound', () => {
  assert.equal(
    searchQuery('sale', { ...EMPTY_FILTERS, budget: '2.5cr-plus' }),
    'purpose=sale&limit=60&minPricePaise=2500000000',
  );
});

test('the badge counts filters, not values, and ignores sort', () => {
  assert.equal(activeFilterCount(EMPTY_FILTERS), 0);
  assert.equal(
    activeFilterCount({
      ...EMPTY_FILTERS,
      q: 'garden',
      propertyTypes: ['villa', 'plot'],
      isOwnerOnly: true,
      sort: 'price_high_low',
    }),
    3,
  );
});

test('toggling adds or removes without touching the original', () => {
  const start = ['1'];
  assert.deepEqual(toggled(start, '2'), ['1', '2']);
  assert.deepEqual(toggled(start, '1'), []);
  assert.deepEqual(start, ['1']);
});

test('PG, meals and photos-only filters become the API parameters', () => {
  const query = searchQuery('rent', {
    ...EMPTY_FILTERS,
    propertyTypes: ['pg'],
    pgFor: 'women',
    hasMeals: true,
    hasPhotosOnly: true,
  });
  assert.match(query, /pgFor=women/);
  assert.match(query, /food=true/);
  assert.match(query, /hasPhotos=true/);
  assert.equal(
    activeFilterCount({ ...EMPTY_FILTERS, pgFor: 'men', hasMeals: true, hasPhotosOnly: true }),
    3,
  );
});
