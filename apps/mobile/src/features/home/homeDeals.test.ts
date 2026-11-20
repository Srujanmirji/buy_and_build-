import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealSearch } from '../estate/deals.ts';
import { HOME_DEALS, chooseCity, parseDeal } from './homeDeals.ts';

const DHARWAD = { name: 'Dharwad', slug: 'dharwad', total: 40 };
const HUBLI = { name: 'Hubballi', slug: 'hubballi', total: 12 };

test('Home shows the design\'s five chips in order', () => {
  assert.deepEqual(HOME_DEALS.map((deal) => deal.label), ['Buy', 'Rent', 'PG', 'Projects', 'Commercial']);
});

test('an unknown or missing deal in the URL means Buy', () => {
  assert.equal(parseDeal(undefined), 'buy');
  assert.equal(parseDeal('lease'), 'buy');
  assert.equal(parseDeal('pg'), 'pg');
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

test('the chosen city wins, else the busiest, else none', () => {
  assert.equal(chooseCity([DHARWAD, HUBLI], 'hubballi'), HUBLI);
  assert.equal(chooseCity([DHARWAD, HUBLI], undefined), DHARWAD);
  // A city that dropped off the list falls back rather than showing nothing.
  assert.equal(chooseCity([DHARWAD, HUBLI], 'belagavi'), DHARWAD);
  assert.equal(chooseCity([], 'dharwad'), null);
});
