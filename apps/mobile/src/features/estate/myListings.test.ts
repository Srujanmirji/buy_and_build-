import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Listing } from '@buybuild/contracts/types';
import {
  askedByCode,
  leadsForListing,
  askedThisMonth,
  asLeadStatus,
  asListingFilter,
  actionLabel,
  expiryNote,
  emptyFilterCopy,
  filterListings,
  hubListings,
  listingActions,
  listingCaption,
  newLeadsFirst,
  ownListingName,
  ownListingPrice,
  peopleCount,
  shortTitle,
  reviewNote,
  listingStrength,
  ownerStatus,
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
  const all = [
    listing(),
    listing({ id: 'b', status: 'paused' }),
    listing({ id: 'c', status: 'unavailable' }),
  ];
  assert.deepEqual(
    filterListings(all, 'paused').map((l) => l.id),
    ['b'],
  );
  assert.deepEqual(
    filterListings(all, 'rented').map((l) => l.id),
    ['c'],
  );
  assert.equal(filterListings(all, 'all').length, 3);
  assert.equal(asListingFilter('nonsense'), 'all');
  assert.equal(asListingFilter('live'), 'live');
});

const NOW = new Date('2026-12-12T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString();

test('the menu offers only what the API accepts from each state, delete last', () => {
  assert.deepEqual(listingActions({ status: 'published', expiresAt: inDays(30) }, NOW), [
    'pause',
    'mark_unavailable',
    'delete',
  ]);
  assert.deepEqual(listingActions({ status: 'paused', expiresAt: inDays(3) }, NOW), [
    'resume',
    'delete',
  ]);
  assert.deepEqual(listingActions({ status: 'unavailable' }, NOW), ['put_back', 'delete']);
  // Taken down by our team: the owner cannot bring it back this way.
  assert.deepEqual(listingActions({ status: 'rejected' }, NOW), ['delete']);
});

test('an expired listing offers Renew, and a live one Keep it live in its last week only', () => {
  assert.deepEqual(listingActions({ status: 'expired', expiresAt: inDays(-1) }, NOW), [
    'renew',
    'delete',
  ]);
  const due = ['keep_live', 'pause', 'mark_unavailable', 'delete'];
  assert.deepEqual(listingActions({ status: 'published', expiresAt: inDays(7) }, NOW), due);
  assert.deepEqual(listingActions({ status: 'published', expiresAt: inDays(1) }, NOW), due);
  // Past its date but the nightly job hasn't run yet: still worth keeping live.
  assert.deepEqual(listingActions({ status: 'published', expiresAt: inDays(-0.1) }, NOW), due);
  assert.deepEqual(listingActions({ status: 'published', expiresAt: inDays(7.01) }, NOW), [
    'pause',
    'mark_unavailable',
    'delete',
  ]);
  assert.deepEqual(listingActions({ status: 'published', expiresAt: null }, NOW), [
    'pause',
    'mark_unavailable',
    'delete',
  ]);
  assert.deepEqual(listingActions({ status: 'published' }, NOW), [
    'pause',
    'mark_unavailable',
    'delete',
  ]);
});

test('renew and keep-live have their own words, and expired is its own status', () => {
  assert.equal(actionLabel('renew', 'sale'), 'Renew');
  assert.equal(actionLabel('keep_live', 'rent'), 'Keep it live');
  assert.deepEqual(ownerStatus({ status: 'expired', purpose: 'rent' }), {
    label: 'Expired',
    tone: 'warning',
  });
});

test('a draft reads Draft, and can only be deleted: no pause, renew or availability', () => {
  assert.deepEqual(ownerStatus({ status: 'draft', purpose: 'rent' }), {
    label: 'Draft',
    tone: 'neutral',
  });
  assert.deepEqual(listingActions({ status: 'draft' }, NOW), ['delete']);
  assert.equal(expiryNote({ status: 'draft' }, NOW), null);
});

test('the row says when a listing leaves search, and that an expired one is out of it', () => {
  assert.equal(
    expiryNote({ status: 'expired', expiresAt: inDays(-2) }, NOW),
    'Out of search. Renew to bring it back.',
  );
  assert.equal(
    expiryNote({ status: 'published', expiresAt: '2026-12-18T10:00:00Z' }, NOW),
    `Leaves search on ${new Date('2026-12-18T10:00:00Z').getDate()} Dec 2026`,
  );
  assert.equal(
    expiryNote({ status: 'published', expiresAt: inDays(-0.1) }, NOW),
    'Leaving search now unless you keep it live.',
  );
  assert.equal(expiryNote({ status: 'published', expiresAt: inDays(30) }, NOW), null);
  assert.equal(expiryNote({ status: 'paused', expiresAt: inDays(2) }, NOW), null);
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

test('asked this month counts from the 1st, and says 500+ when the list is full', () => {
  const now = new Date(2026, 10, 20);
  const items = [
    { revealedAt: new Date(2026, 10, 2).toISOString(), buyerPhone: '+919800000001' },
    { revealedAt: new Date(2026, 9, 30).toISOString(), buyerPhone: '+919800000002' },
  ];
  assert.equal(askedThisMonth(items, now), '1');
  const full = Array.from({ length: 500 }, (_, index) => ({
    revealedAt: new Date(2026, 10, 3).toISOString(),
    buyerPhone: `+91980000${String(index).padStart(4, '0')}`,
  }));
  assert.equal(askedThisMonth(full, now), '500+');
  assert.equal(askedThisMonth(full.slice(0, 60), now), '60');
});

test('a buyer who revealed the number and also sent an enquiry is one person', () => {
  const buyerPhone = '+919800000001';
  const items = [
    { revealedAt: new Date(2026, 10, 2).toISOString(), buyerPhone },
    { revealedAt: new Date(2026, 10, 3).toISOString(), buyerPhone },
  ];
  assert.equal(askedThisMonth(items, new Date(2026, 10, 20)), '1');
});

test('a lead status from the URL is one of the four, or All', () => {
  assert.equal(asLeadStatus('visit_planned'), 'visit_planned');
  assert.equal(asLeadStatus('spam'), null);
  assert.equal(asLeadStatus(undefined), null);
});

test('strength matches the website: complete is 100, and the first gap is the tip', () => {
  assert.deepEqual(listingStrength(listing()), { percent: 100, tip: null });
  const bare = listingStrength(
    listing({ completeness: { ...listing().completeness!, photoCount: 0 } }),
  );
  assert.equal(bare?.percent, 70);
  assert.equal(bare?.tip, 'Add a photo — buyers scroll past listings without one.');
});

test('no strength nudge on a listing that is sold, rented or taken down', () => {
  assert.equal(listingStrength(listing({ status: 'unavailable' })), null);
  assert.equal(listingStrength(listing({ status: 'rejected' })), null);
});

test('a taken-down listing says why it was taken down, and says so plainly when no reason was kept', () => {
  assert.deepEqual(
    reviewNote({ status: 'rejected', reviewerFeedback: ' Photos are of another flat. ' }),
    {
      title: 'Why it was taken down',
      text: 'Photos are of another flat.',
    },
  );
  for (const reviewerFeedback of [null, undefined, '', '   ']) {
    const note = reviewNote({ status: 'rejected', reviewerFeedback });
    assert.equal(note?.title, 'Why it was taken down');
    assert.match(note?.text ?? '', /did not record a reason/);
  }
});

test('other listings show a reviewer note only when there is one', () => {
  assert.deepEqual(
    reviewNote({ status: 'changes_required', reviewerFeedback: 'Add a floor plan.' }),
    {
      title: 'Reviewer’s note',
      text: 'Add a floor plan.',
    },
  );
  assert.equal(reviewNote({ status: 'published', reviewerFeedback: null }), null);
  assert.equal(reviewNote({ status: 'archived', reviewerFeedback: '  ' }), null);
});

test('an empty filter with more pages to load does not claim there are none', () => {
  assert.equal(emptyFilterCopy('paused', false).title, 'No paused listings');
  assert.equal(emptyFilterCopy('rented', false).title, 'None rented out');
  assert.match(emptyFilterCopy('paused', true).title, /shown so far/);
  assert.match(emptyFilterCopy('paused', true).message, /Show more/);
});

test('a card says how complete a listing is and what to add, one to a line', () => {
  const completeness = {
    photoCount: 0,
    hasArea: true,
    hasBedrooms: true,
    hasDeposit: true,
    hasAvailableFrom: true,
    hasPossession: true,
    descriptionLength: 100,
  };
  const live = listing({ status: 'published', completeness, expiresAt: '2026-12-30T10:00:00' });

  assert.match(listingCaption(live) ?? '', /^\d+% complete\nAdd a photo\.$/);
  assert.match(
    listingCaption({ ...live, status: 'paused' }) ?? '',
    /^\d+% complete\nAdd a photo\.$/,
  );
  assert.equal(listingCaption(listing({ status: 'paused', completeness: undefined })), null);
  assert.equal(listingCaption(listing({ status: 'draft' })), null);
});

test('a listing is named and priced as on a card', () => {
  const flat = listing({ title: '2 BHK flat for rent in Vidyanagar', monthlyRentPaise: 1_800_000 });
  assert.equal(ownListingName(flat), '2 BHK flat, Vidyanagar');
  assert.equal(
    ownListingName(listing({ title: 'Sunny corner villa' })),
    'Sunny corner villa, Vidyanagar',
  );
  assert.equal(
    shortTitle('Quiet home for sale in a gated colony'),
    'Quiet home for sale in a gated colony',
  );
  assert.equal(ownListingPrice(flat), '₹18,000 a month');
});

test('the Sell tab shows live listings before the rest', () => {
  const rows = [
    listing({ id: 'draft', status: 'draft' }),
    listing({ id: 'a', status: 'published' }),
    listing({ id: 'b', status: 'published' }),
  ];
  assert.deepEqual(
    hubListings(rows, 2).map((row) => row.id),
    ['a', 'b'],
  );
  assert.deepEqual(
    hubListings(rows.slice(0, 1), 2).map((row) => row.id),
    ['draft'],
  );
});

test('the large card goes to a live listing that has a photo', () => {
  const rows = [
    listing({ id: 'bare', status: 'published' }),
    listing({ id: 'draft', status: 'draft', coverImageUrl: '/d.jpg' }),
    listing({ id: 'seen', status: 'published', coverImageUrl: '/s.jpg' }),
  ];
  assert.deepEqual(
    hubListings(rows, 2).map((row) => row.id),
    ['seen', 'bare'],
  );
});

test('new leads come first and each part keeps its order', () => {
  const leads = [
    { id: 1, status: 'called' },
    { id: 2, status: 'new' },
    { id: 3, status: 'closed' },
    { id: 4, status: 'new' },
  ] as const;
  assert.deepEqual(
    newLeadsFirst(leads).map((lead) => lead.id),
    [2, 4, 1, 3],
  );
});

test('the headline counts people in words', () => {
  assert.deepEqual(['0', '1', '5', '500+'].map(peopleCount), [
    'No one',
    '1 person',
    '5 people',
    '500+ people',
  ]);
});

test('a listing in the address shows only the people who asked about that home', () => {
  const lead = (
    id: string,
    subjectType: 'listing' | 'project' | 'provider',
    subjectCode: string,
  ) => ({
    id,
    subjectType,
    subjectCode,
  });
  const leads = [
    lead('1', 'listing', 'BNB-1'),
    lead('2', 'listing', 'BNB-2'),
    lead('3', 'provider', 'BNB-1'),
  ];
  assert.deepEqual(
    leadsForListing(leads, 'BNB-1').map((each) => each.id),
    ['1'],
  );
  assert.equal(leadsForListing(leads, undefined).length, 3);
  assert.equal(leadsForListing(leads, '').length, 3);
  assert.deepEqual(leadsForListing(leads, 'BNB-9'), []);
});
