import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSearchQuery } from './search-query.js';

test('a blank number filter is one left empty, not zero', () => {
  const blank = parseSearchQuery({ maxPricePaise: '', maxAreaSqft: ' ', minPricePaise: '', limit: '' });
  assert.equal(blank.maxPricePaise, undefined);
  assert.equal(blank.maxAreaSqft, undefined);
  assert.equal(blank.minPricePaise, undefined);
  assert.equal(blank.limit, undefined);

  const typed = parseSearchQuery({ maxPricePaise: '0', maxAreaSqft: '900', limit: '12' });
  assert.equal(typed.maxPricePaise, 0);
  assert.equal(typed.maxAreaSqft, 900);
  assert.equal(typed.limit, 12);
});
