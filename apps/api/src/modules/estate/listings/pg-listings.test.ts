import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_SEARCH_LIMIT, MAX_SEARCH_OFFSET, parseSearchQuery } from './search-query.js';
import { pgRent } from './listings.service.js';

const TWIN = { sharing: 2, rentPaise: 6_500_00 };
const SINGLE = { sharing: 1, rentPaise: 9_000_00, hasAttachedBath: true };
const PG = {
  purpose: 'rent' as const,
  propertyType: 'pg',
  pgFor: 'women',
  pgRoomOptions: [SINGLE, TWIN],
};

test('a PG is priced at its cheapest bed', () => {
  assert.equal(pgRent(PG), 6_500_00);
});

test('a PG is rented, says who it takes, and has one to six kinds of room', () => {
  assert.throws(() => pgRent({ ...PG, purpose: 'sale' }), /for rent/);
  assert.throws(() => pgRent({ ...PG, pgFor: null }), /men, women or anyone/);
  assert.throws(() => pgRent({ ...PG, pgRoomOptions: [] }), /one to six/);
  assert.throws(
    () => pgRent({ ...PG, pgRoomOptions: [TWIN, { ...TWIN, rentPaise: 7_000_00 }] }),
    /appears once/,
  );
  // The same sharing with an attached bath is a different room.
  assert.equal(
    pgRent({
      ...PG,
      pgRoomOptions: [TWIN, { ...TWIN, hasAttachedBath: true, rentPaise: 7_000_00 }],
    }),
    6_500_00,
  );
});

test('nothing but a PG carries PG details', () => {
  assert.equal(pgRent({ purpose: 'rent', propertyType: 'apartment' }), undefined);
  assert.throws(
    () => pgRent({ purpose: 'rent', propertyType: 'apartment', pgFor: 'men' }),
    /Only a PG/,
  );
  assert.throws(
    () => pgRent({ purpose: 'rent', propertyType: 'apartment', pgRoomOptions: [TWIN] }),
    /Only a PG/,
  );
});

test('PG search filters read from the query, dropping what they do not know', () => {
  const filters = parseSearchQuery({
    propertyType: 'pg',
    pgFor: 'women',
    food: 'true',
    sharing: '2,3,9',
  });
  assert.deepEqual(filters.propertyType, ['pg']);
  assert.equal(filters.pgFor, 'women');
  assert.equal(filters.food, true);
  assert.deepEqual(filters.sharing, [2, 3]);
  assert.equal(parseSearchQuery({ pgFor: 'anyone' }).pgFor, undefined);
});

test('search paging and bounds are clamped, so a bad query string cannot become a 500', () => {
  assert.equal(parseSearchQuery({ limit: '-5' }).limit, undefined);
  assert.equal(parseSearchQuery({ limit: '0' }).limit, undefined);
  assert.equal(parseSearchQuery({ limit: '0.5' }).limit, undefined);
  assert.equal(parseSearchQuery({ limit: '500' }).limit, MAX_SEARCH_LIMIT);
  assert.equal(parseSearchQuery({ limit: '12' }).limit, 12);
  assert.equal(parseSearchQuery({ offset: '-1' }).offset, undefined);
  assert.equal(parseSearchQuery({ offset: '1e21' }).offset, undefined);
  assert.equal(parseSearchQuery({ offset: '99999' }).offset, MAX_SEARCH_OFFSET);
  assert.equal(parseSearchQuery({ minPricePaise: '1e21' }).minPricePaise, undefined);
  assert.equal(parseSearchQuery({ maxAreaSqft: '9007199254740993' }).maxAreaSqft, undefined);
  assert.equal(parseSearchQuery({ minPricePaise: '2500000' }).minPricePaise, 2_500_000);
});
