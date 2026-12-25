import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import { COMMERCIAL_TYPES, EMPTY_FILTERS } from './searchFilters.ts';
import { countWords, foundNoun, keptFilters, leadPlace, postedLine, resultRows, resultWords } from './searchResults.ts';

const NOW = new Date('2026-12-25T12:00:00Z');
const home = (extra: Partial<PublicListing> = {}) =>
  ({
    listingCode: 'BNB-1',
    purpose: 'sale',
    propertyType: 'villa',
    bedrooms: 4,
    salePricePaise: 1_850_000_000,
    localityPublic: 'Keshwapur',
    city: 'Hubballi',
    listedBy: 'owner',
    publishedAt: '2026-12-21T12:00:00Z',
    ...extra,
  }) as PublicListing;

const shape = (deal: Parameters<typeof resultRows>[0], count: number) =>
  resultRows(deal, Array.from({ length: count }, (_, i) => i)).map((row) => `${row.kind}:${row.items.length}`);

test('each deal lays its results out as its board draws them', () => {
  assert.deepEqual(shape('buy', 4), ['large:1', 'pair:2', 'large:1']);
  assert.deepEqual(shape('commercial', 3), ['large:1', 'pair:2']);
  assert.deepEqual(shape('rent', 4), ['large:1', 'stack:3']);
  assert.deepEqual(shape('pg', 3), ['large:1', 'row:1', 'row:1']);
});

test('a short last group never leaves half a row empty', () => {
  assert.deepEqual(shape('buy', 2), ['large:1', 'large:1']);
  assert.deepEqual(shape('rent', 3), ['large:1', 'pair:2']);
  assert.deepEqual(shape('rent', 2), ['large:1', 'large:1']);
  assert.deepEqual(shape('buy', 0), []);
});

test('a search card names who listed it, without the date', () => {
  const large = resultWords(home({ superBuiltUpAreaSqft: 2850 }), 'large', NOW);
  assert.equal(large.title, '4 BHK villa, Keshwapur');
  assert.equal(large.priceUnit, undefined);
  assert.equal(large.meta?.split('\n').at(-1), 'Owner');
  const small = resultWords(home(), 'small', NOW);
  assert.equal(small.title, '4 BHK villa');
  assert.equal(small.place, 'Keshwapur');
});

test('rent is a month, and a PG says meals only when the rent covers food', () => {
  const pg = home({ purpose: 'rent', propertyType: 'pg', pgFor: 'women', monthlyRentPaise: 650_000 });
  assert.equal(resultWords(pg, 'large', NOW).priceUnit, '/ month');
  assert.equal(resultWords({ ...pg, foodCharges: 'included' }, 'large', NOW).meta, 'Meals included\nOwner');
  assert.equal(resultWords({ ...pg, meals: ['dinner'] }, 'large', NOW).meta, 'Meals available\nOwner');
  assert.equal(resultWords(pg, 'large', NOW).meta, 'Owner');
  assert.equal(postedLine(pg, NOW), 'Owner, 4 days ago');
});

test('the count never calls shops, plots and PGs homes', () => {
  assert.equal(countWords('buy', 16), '16 for sale');
  assert.equal(countWords('buy', 0), '0 for sale');
  assert.equal(countWords('rent', 17), '17 for rent');
  assert.equal(countWords('pg', 3), '3 PGs');
  assert.equal(countWords('pg', 1), '1 PG');
  assert.equal(countWords('commercial', 1), '1 commercial space');
  assert.equal(foundNoun('buy'), 'properties for sale');
  assert.equal(foundNoun('rent'), 'properties for rent');
  assert.equal(foundNoun('commercial'), 'commercial spaces');
});

test('the kept filters read as the budget bars do', () => {
  assert.deepEqual(keptFilters('sale', { ...EMPTY_FILTERS, budget: '1cr-2.5cr', bedrooms: ['3'], q: ' park ' }), [
    '“park”',
    '₹1 Cr to ₹2.5 Cr',
    '3 BHK',
  ]);
  assert.deepEqual(keptFilters('sale', { ...EMPTY_FILTERS, propertyTypes: COMMERCIAL_TYPES }), []);
});

test('the newest viewed home says its place and size on one line', () => {
  assert.equal(leadPlace(home({ localityPublic: 'Keshwapur', superBuiltUpAreaSqft: 2850 })), 'Keshwapur, 2,850 sq ft');
  assert.equal(leadPlace(home({ localityPublic: ' ', city: 'Hubballi', superBuiltUpAreaSqft: null, builtUpAreaSqft: null, carpetAreaSqft: null, plotAreaSqft: null })), 'Hubballi');
});
