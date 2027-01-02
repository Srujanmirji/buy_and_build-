import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import { COMMERCIAL_TYPES, EMPTY_FILTERS, type SearchFilters } from './searchFilters.ts';
import {
  appliedFilters,
  countWords,
  foundNoun,
  keptFilters,
  postedLine,
  relaxations,
  resultWords,
} from './searchResults.ts';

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
  const pg = home({
    purpose: 'rent',
    propertyType: 'pg',
    pgFor: 'women',
    monthlyRentPaise: 650_000,
  });
  assert.equal(resultWords(pg, 'large', NOW).priceUnit, 'a month');
  assert.equal(
    resultWords({ ...pg, foodCharges: 'included' }, 'large', NOW).meta,
    'Meals included\nOwner',
  );
  assert.equal(
    resultWords({ ...pg, meals: ['dinner'] }, 'large', NOW).meta,
    'Meals available\nOwner',
  );
  assert.equal(resultWords(pg, 'large', NOW).meta, 'Owner');
  assert.equal(postedLine(pg, NOW), 'Owner, 4 days ago');
});

test('each filter that is on can be taken off by itself', () => {
  const filters: SearchFilters = {
    ...EMPTY_FILTERS,
    q: 'Unkal',
    budget: '50l-1cr',
    bedrooms: ['3', '4'],
    isOwnerOnly: true,
    posted: ['verified_owner' as const, 'bnb_agent' as const],
  };
  const applied = appliedFilters('sale', filters);
  assert.deepEqual(
    applied.map(({ label }) => label),
    ['₹50 L to ₹1 Cr', '3 BHK, 4+ BHK', 'Owners only', 'Checked by us'],
  );
  const without = applied.reduce<SearchFilters>(
    (left, { patch }) => ({ ...left, ...patch }),
    filters,
  );
  assert.deepEqual(appliedFilters('sale', without), []);
  assert.equal(without.q, 'Unkal');
});

test('the types that make a search Commercial are not a filter to take off', () => {
  const all = { ...EMPTY_FILTERS, propertyTypes: COMMERCIAL_TYPES };
  assert.deepEqual(appliedFilters('sale', all), []);
  const [office] = appliedFilters('sale', { ...all, propertyTypes: ['commercial_office'] });
  assert.deepEqual(office?.patch, { propertyTypes: COMMERCIAL_TYPES });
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
  assert.deepEqual(
    keptFilters('sale', { ...EMPTY_FILTERS, budget: '1cr-2.5cr', bedrooms: ['3'], q: ' park ' }),
    ['“park”', '₹1 Cr to ₹2.5 Cr', '3 BHK'],
  );
  assert.deepEqual(keptFilters('sale', { ...EMPTY_FILTERS, propertyTypes: COMMERCIAL_TYPES }), []);
});

test('no results offers to drop one filter at a time, and never the deal itself', () => {
  const villas = {
    ...EMPTY_FILTERS,
    city: 'Hubli',
    q: 'Unkal',
    bedrooms: ['4'],
    propertyTypes: ['villa' as const],
  };
  assert.deepEqual(
    relaxations('sale', villas).map(({ title, note }) => [title, note]),
    [
      ['Any number of bedrooms', 'Now: 4+ BHK'],
      ['Any type', 'Now: Villa or independent house'],
      ['Look in all of Hubli', 'Now: “Unkal”'],
    ],
  );
  const shops = relaxations('sale', { ...EMPTY_FILTERS, propertyTypes: ['commercial_shop'] });
  assert.deepEqual(
    shops.map(({ patch }) => patch),
    [{ propertyTypes: COMMERCIAL_TYPES }],
  );
  assert.deepEqual(relaxations('rent', { ...EMPTY_FILTERS, propertyTypes: ['pg'] }), []);
});
