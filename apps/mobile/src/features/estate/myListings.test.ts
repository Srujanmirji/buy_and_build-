import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Listing } from '@buybuild/contracts/types';
import {
  askedByCode,
  askedThisMonth,
  asLeadStatus,
  asListingFilter,
  filterListings,
  listingActions,
  listingStrength,
} from './myListings.ts';

const listing = (overrides: Partial<Listing> = {}): Listing => ({
  id: 'a',
  listingCode: 'BNB-1',
  isVerified: false,
  title: '2 BHK',
  purpose: 'rent',
  propertyType: 'apartment',
  status: 'published',
  localityPublic: 'Vidyanagar',
  city: 'Dharwad',
  state: 'Karnataka',
  pincode: '580021',
  monthlyRentPaise: 2_800_000,
  furnishing: 'semi_furnished',
  createdAt: '2026-11-01T00:00:00Z',
  completeness: {
    photoCount: 5,
    descriptionLength: 120,
    hasArea: true,
    hasBedrooms: true,
    hasDeposit: true,
    hasAvailableFrom: true,
    hasPossession: false,
  },
  ...overrides,
});

test('each filter shows only its state, and an unknown one shows all', () => {
  const all = [listing(), listing({ id: 'b', status: 'paused' }), listing({ id: 'c', status: 'unavailable' })];
  assert.deepEqual(filterListings(all, 'paused').map((l) => l.id), ['b']);
  assert.deepEqual(filterListings(all, 'rented').map((l) => l.id), ['c']);
  assert.equal(filterListings(all, 'all').length, 3);
  assert.equal(asListingFilter('nonsense'), 'all');
  assert.equal(asListingFilter('live'), 'live');
});

test('the menu offers only what the API accepts from each state, delete last', () => {
  assert.deepEqual(listingActions('published'), ['pause', 'mark_unavailable', 'delete']);
  assert.deepEqual(listingActions('paused'), ['resume', 'delete']);
  assert.deepEqual(listingActions('unavailable'), ['put_back', 'delete']);
  // Taken down by our team: the owner cannot bring it back this way.
  assert.deepEqual(listingActions('rejected'), ['delete']);
});

test('asked counts come from one response, listings only', () => {
  const asked = askedByCode({
    items: [
      { subjectType: 'listing', subjectCode: 'BNB-1', count: 4 },
      { subjectType: 'provider', subjectCode: 'BNB-1', count: 9 },
    ],
  });
  assert.equal(asked('BNB-1'), 4);
  assert.equal(asked('BNB-2'), 0);
  // Not loaded: unknown, not zero.
  assert.equal(askedByCode(undefined)('BNB-1'), null);
});

test('asked this month counts from the 1st, and says 50+ when the list is full', () => {
  const now = new Date(2026, 10, 20);
  const items = [{ revealedAt: new Date(2026, 10, 2).toISOString() }, { revealedAt: new Date(2026, 9, 30).toISOString() }];
  assert.equal(askedThisMonth(items, now), '1');
  const full = Array.from({ length: 50 }, () => ({ revealedAt: new Date(2026, 10, 3).toISOString() }));
  assert.equal(askedThisMonth(full, now), '50+');
});

test('a lead status from the URL is one of the four, or All', () => {
  assert.equal(asLeadStatus('visit_planned'), 'visit_planned');
  assert.equal(asLeadStatus('spam'), null);
  assert.equal(asLeadStatus(undefined), null);
});

test('strength matches the website: complete is 100, and the first gap is the tip', () => {
  assert.deepEqual(listingStrength(listing()), { percent: 100, tip: null });
  const bare = listingStrength(listing({ completeness: { ...listing().completeness!, photoCount: 0 } }));
  assert.equal(bare?.percent, 70);
  assert.equal(bare?.tip, 'Add a photo — buyers scroll past listings without one.');
});

test('no strength nudge on a listing that is sold, rented or taken down', () => {
  assert.equal(listingStrength(listing({ status: 'unavailable' })), null);
  assert.equal(listingStrength(listing({ status: 'rejected' })), null);
});
