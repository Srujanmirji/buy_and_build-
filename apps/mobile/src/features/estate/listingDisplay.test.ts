import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import {
  isListingPublic,
  listingFacts,
  listingPlace,
  listingPrice,
  listingStatusLabel,
  propertyTypeLabel,
} from './listingDisplay.ts';

const listing = (over: Partial<PublicListing> = {}): PublicListing => ({
  id: 'l1',
  listingCode: 'PROP-2026-580608',
  title: 'Villa in Vidyanagar',
  purpose: 'sale',
  propertyType: 'villa',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-09-01T00:00:00.000Z',
  salePricePaise: 8_800_000_000,
  ...over,
});

test('a sale quotes its price', () => {
  assert.equal(listingPrice(listing()), '₹8.8 Cr');
});

test('a rental quotes its rent per month', () => {
  assert.equal(
    listingPrice(listing({ purpose: 'rent', salePricePaise: null, monthlyRentPaise: 2_500_000 })),
    '₹25,000/month',
  );
});

test('no price says so, rather than showing zero', () => {
  assert.equal(listingPrice(listing({ salePricePaise: null })), 'Price on request');
  assert.equal(
    listingPrice(listing({ purpose: 'rent', monthlyRentPaise: null })),
    'Rent on request',
  );
});

test('facts show only what was filled in', () => {
  // How every listing in production looks today: a type and nothing else.
  assert.deepEqual(listingFacts(listing()), ['Villa or independent house']);

  assert.deepEqual(
    listingFacts(listing({ propertyType: 'apartment', bedrooms: 3, builtUpAreaSqft: 1450 })),
    ['Apartment', '3 BHK', '1,450 sq.ft'],
  );
});

test('a zero is not a fact', () => {
  // "0 BHK" on a plot reads as a broken listing, not as land.
  assert.deepEqual(listingFacts(listing({ propertyType: 'plot', bedrooms: 0, builtUpAreaSqft: 0 })), [
    'Plot or land',
  ]);
});

test('the place is the public locality, never more', () => {
  assert.equal(listingPlace(listing()), 'Vidyanagar, Hubballi');
  assert.equal(listingPlace(listing({ localityPublic: ' ' })), 'Hubballi');
});

test('every property type the API can send has a label', () => {
  for (const id of [
    'apartment', 'villa', 'plot', 'commercial_office',
    'commercial_shop', 'warehouse', 'industrial', 'agricultural',
  ] as const) {
    assert.notEqual(propertyTypeLabel(id), id, id);
  }
});

test('an owner sees every status in words', () => {
  assert.equal(listingStatusLabel('published'), 'Live');
  assert.equal(listingStatusLabel('rejected'), 'Taken down');
  assert.equal(listingStatusLabel('changes_required'), 'Changes needed');
});

test('a status the app does not know is shown as itself, not mislabelled', () => {
  assert.equal(listingStatusLabel('archived_by_admin'), 'archived by admin');
});

test('only a published listing has a public page to open', () => {
  assert.equal(isListingPublic('published'), true);
  for (const status of ['draft', 'pending_review', 'rejected', 'paused']) {
    assert.equal(isListingPublic(status), false, status);
  }
});
