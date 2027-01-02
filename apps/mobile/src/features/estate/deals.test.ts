import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealInWords, searchForWords } from './deals.ts';
import { COMMERCIAL_TYPES } from './searchFilters.ts';

test('words that say to rent or to buy are heard', () => {
  assert.equal(dealInWords('2 BHK for rent'), 'rent');
  assert.equal(dealInWords('Rental house'), 'rent');
  assert.equal(dealInWords('house rentals'), 'rent');
  assert.equal(dealInWords('flat For Sale'), 'sale');
  assert.equal(dealInWords('buy a plot'), 'sale');
});

test('words that say neither, or both, leave the deal alone', () => {
  assert.equal(dealInWords('2 BHK'), null);
  // Part of a name is not the word.
  assert.equal(dealInWords('Trent Nagar, Current colony'), null);
  assert.equal(dealInWords('sale yard road'), null);
  assert.equal(dealInWords('buy or rent'), null);
  assert.equal(dealInWords('flat for rent or sale'), null);
});

test('the words move a search to their deal, and keep the place and the words', () => {
  const rent = searchForWords('buy', 'Hubballi', '2 BHK for rent');
  assert.equal(rent.purpose, 'rent');
  assert.equal(rent.filters.q, '2 BHK for rent');
  assert.equal(rent.filters.city, 'Hubballi');
  assert.equal(searchForWords('rent', '', 'house for sale').purpose, 'sale');
  assert.equal(searchForWords('buy', '', '2 BHK').purpose, 'sale');
  assert.equal(searchForWords('rent', '', '2 BHK').purpose, 'rent');
});

test('PG and Commercial stay picked when the words agree or can be met inside them', () => {
  assert.deepEqual(searchForWords('pg', '', 'room for rent').filters.propertyTypes, ['pg']);
  const office = searchForWords('commercial', '', 'office for rent');
  assert.equal(office.purpose, 'rent');
  assert.deepEqual(office.filters.propertyTypes, COMMERCIAL_TYPES);
  assert.deepEqual(searchForWords('pg', '', 'buy a flat').filters.propertyTypes, []);
});
