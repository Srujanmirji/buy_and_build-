import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealSearch } from '../estate/deals.ts';
import { HOME_DEALS } from './homeDeals.ts';

test('Home shows its five chips in order', () => {
  assert.deepEqual(
    HOME_DEALS.map((deal) => deal.label),
    ['Buy', 'Rent', 'PG', 'Projects', 'Commercial'],
  );
});

test('each deal asks the search the same question as the website', () => {
  assert.equal(dealSearch('buy', 'Dharwad').purpose, 'sale');
  assert.equal(dealSearch('rent', 'Dharwad').purpose, 'rent');
  assert.deepEqual(dealSearch('pg', 'Dharwad').filters.propertyTypes, ['pg']);
  assert.equal(dealSearch('pg', 'Dharwad').purpose, 'rent');
  assert.ok(dealSearch('commercial', 'Dharwad').filters.propertyTypes.includes('commercial_shop'));
});

test('the city and the typed words go into the search', () => {
  const { filters } = dealSearch('buy', 'Dharwad', 'Vidyanagar');
  assert.equal(filters.city, 'Dharwad');
  assert.equal(filters.q, 'Vidyanagar');
});
