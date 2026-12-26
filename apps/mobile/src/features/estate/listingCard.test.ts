import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import { cardDetail, cardPrice, cardTitle, homeName, shortType } from './listingCard.ts';

const NOW = new Date('2026-12-24T12:00:00Z');
const listing = (over: Partial<PublicListing>) =>
  ({
    purpose: 'sale',
    propertyType: 'apartment',
    bedrooms: 3,
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    salePricePaise: 1_24_00_000_00,
    builtUpAreaSqft: 1640,
    listedBy: 'builder',
    publishedAt: '2026-12-22T10:00:00Z',
    possessionStatus: 'ready',
    ...over,
  }) as PublicListing;

test('a card reads as the design words it', () => {
  assert.equal(cardTitle(listing({})), '3 BHK flat, Gokul Road');
  assert.equal(cardDetail(listing({}), 'posted', NOW), '1,640 sq ft · Builder, 2 days ago');
  assert.equal(cardDetail(listing({}), 'possession', NOW), '1,640 sq ft · Ready to move');
  assert.deepEqual(cardPrice(listing({})), { amount: '₹1.24 Cr', unit: null });
});

test('the home alone, for a row that gives the place its own line', () => {
  assert.equal(homeName(listing({ bedrooms: 2 })), '2 BHK flat');
});

test('a rent that is only a room or a share never reads as the whole home', () => {
  const rent = (occupancy: PublicListing['occupancy'], bedrooms: number | null = 3) =>
    homeName(listing({ purpose: 'rent', occupancy, bedrooms }));
  assert.equal(rent('flatmates'), 'Room in 3 BHK flat');
  assert.equal(rent('flatmates', null), 'Room in flat');
  assert.equal(rent('sharing'), 'Shared 3 BHK flat');
  assert.equal(rent('whole'), '3 BHK flat');
  // A sale keeps no occupancy; an old answer left on one is ignored.
  assert.equal(homeName(listing({ occupancy: 'flatmates' })), '3 BHK flat');
});

test('a rent says a month beside the amount', () => {
  assert.equal(
    cardPrice(listing({ purpose: 'rent', monthlyRentPaise: 18_000_00 })).unit,
    'a month',
  );
  assert.equal(cardPrice(listing({ purpose: 'rent', monthlyRentPaise: null })).unit, null);
});

test('nothing is made up for what the poster left out', () => {
  const plot = listing({
    propertyType: 'plot',
    bedrooms: null,
    localityPublic: ' ',
    builtUpAreaSqft: null,
    listedBy: undefined,
  });
  assert.equal(cardTitle(plot), 'Plot or land, Hubballi');
  assert.equal(cardDetail(plot, 'posted', NOW), '2 days ago');
  assert.equal(cardDetail({ ...plot, possessionStatus: null }, 'possession', NOW), '');
  assert.equal(
    cardTitle(listing({ propertyType: 'pg', pgFor: 'women', bedrooms: null })),
    'PG for women, Gokul Road',
  );
});

test("the type inside a sentence is the design's short word, or its full name in lower case", () => {
  assert.equal(shortType('villa'), 'villa');
  assert.equal(shortType('commercial_shop'), 'shop or showroom');
});
