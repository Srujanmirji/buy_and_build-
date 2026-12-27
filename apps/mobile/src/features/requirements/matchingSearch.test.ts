import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchingSearch } from './matchingSearch.ts';

test('a requirement opens the search it describes', () => {
  const params = matchingSearch({
    intent: 'buy',
    city: 'Hubli',
    propertyTypes: ['apartment'],
    bedrooms: [0, 4],
    budgetMaxPaise: 5_000_000_00,
  });
  assert.equal(params.city, 'Hubli');
  assert.match(JSON.stringify(params), /apartment/);
  assert.equal(params.bhk, '0,4', '1 RK and 4+ BHK are the ends of the search list');
});
