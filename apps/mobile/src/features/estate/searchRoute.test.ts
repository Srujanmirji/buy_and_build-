import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_FILTERS } from './searchFilters.ts';
import { fromRouteParams, toRouteParams } from './searchRoute.ts';

test('every filter survives the URL, including the ones the website URL drops', () => {
  const filters = {
    ...EMPTY_FILTERS,
    city: 'Dharwad',
    q: 'Vidyanagar',
    propertyTypes: ['apartment' as const, 'builder_floor' as const],
    bedrooms: ['2', '3'],
    budget: '10k-25k',
    furnishing: ['semi_furnished' as const, 'fully_furnished' as const],
    posted: ['verified_owner' as const, 'bnb_agent' as const],
    hasPhotosOnly: true,
    sort: 'price_low_high' as const,
  };
  assert.deepEqual(fromRouteParams(toRouteParams('rent', filters)), { purpose: 'rent', filters });
});

test('unset filters clear their key rather than leave an old value', () => {
  const params = toRouteParams('sale', EMPTY_FILTERS);
  assert.equal(params.purpose, 'sale');
  assert.ok('bhk' in params && params.bhk === undefined);
});

test('junk in the URL is dropped', () => {
  const { purpose, filters } = fromRouteParams({
    purpose: 'lease',
    types: 'castle,villa',
    bhk: '9,2',
    budget: '10k-25k',
  });
  assert.equal(purpose, 'sale');
  assert.deepEqual(filters.propertyTypes, ['villa']);
  assert.deepEqual(filters.bedrooms, ['2']);
  // A rent band on a sale search means nothing, so it is dropped.
  assert.equal(filters.budget, '');
});
