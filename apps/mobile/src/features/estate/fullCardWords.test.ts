import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import { fullCardWords } from './fullCardWords.ts';

const NOW = new Date('2026-12-25T12:00:00Z');
const home = {
  listingCode: 'A',
  purpose: 'sale',
  propertyType: 'apartment',
  bedrooms: 3,
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  salePricePaise: 1_24_00_000_00,
  builtUpAreaSqft: 1640,
  listedBy: 'builder',
  possessionStatus: 'ready',
  publishedAt: null,
} as PublicListing;

test('a search result has the home and place on the left and its facts on the right', () => {
  assert.deepEqual(fullCardWords(home, 'posted', 'large', NOW), {
    price: '₹1.24 Cr',
    title: '3 BHK flat, Gokul Road',
    meta: '1,640 sq ft\nBuilder',
  });
});

test('a saved home has its place, area and state under its name', () => {
  assert.deepEqual(fullCardWords(home, 'possession', 'large', NOW), {
    price: '₹1.24 Cr',
    title: '3 BHK flat',
    place: 'Gokul Road, 1,640 sq ft, ready to move',
  });
});

test('a half width card stacks them, and a rent says a month', () => {
  const rental = { ...home, purpose: 'rent', monthlyRentPaise: 18_000_00 } as PublicListing;
  assert.deepEqual(fullCardWords(rental, 'posted', 'small', NOW), {
    price: '₹18,000 a month',
    title: '3 BHK flat',
    place: 'Gokul Road',
    meta: '1,640 sq ft\nBuilder',
  });
});
