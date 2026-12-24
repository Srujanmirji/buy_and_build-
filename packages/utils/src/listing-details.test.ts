import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import { cardBadges, headlineArea, listingGroups, localityFacts } from './listing-details.ts';
import { houseRules, listingFacts, ratePerSqft } from './listing-facts.ts';

const listing = (over: Partial<PublicListing> = {}): PublicListing => ({
  id: '1',
  listingCode: 'BNB-1',
  isAvailable: true,
  isVerified: false,
  title: 'A property',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Keshwapur',
  city: 'Hubballi',
  state: 'Karnataka',
  publishedAt: null,
  ...over,
});
const groupIds = (over: Partial<PublicListing>) => listingGroups(listing(over)).map((group) => group.id);
const factsOf = (id: string, over: Partial<PublicListing>) =>
  listingGroups(listing(over)).find((group) => group.id === id)?.facts ?? [];

test('a group with nothing to say is left out', () => {
  assert.deepEqual(groupIds({}), []);
});

test('plot, office and PG details each go only to their own kind', () => {
  const stale = { plotLengthFt: 60, plotBreadthFt: 40, cabins: 4, pgTotalBeds: 12 };
  assert.deepEqual(groupIds({ ...stale, propertyType: 'plot' }), ['plot']);
  assert.deepEqual(groupIds({ ...stale, propertyType: 'commercial_office' }), ['commercial']);
  assert.deepEqual(groupIds({ ...stale, propertyType: 'pg', purpose: 'rent' }), ['pg']);
  assert.deepEqual(groupIds({ ...stale, propertyType: 'apartment' }), []);
});

test('a plot reads its size, road and corner; nothing blank gets through', () => {
  assert.deepEqual(factsOf('plot', { propertyType: 'plot', plotLengthFt: 60, plotBreadthFt: 40, roadWidthFt: 30, isCornerProperty: false }), [
    { label: 'Plot size', value: '60 × 40 ft' },
    { label: 'Road width', value: '30 ft' },
    { label: 'Corner plot', value: 'No' },
  ]);
});

test('office seats read as one number or a range', () => {
  const office = { propertyType: 'commercial_office' as const };
  assert.deepEqual(factsOf('commercial', { ...office, seatsMin: 40, seatsMax: 60 }), [{ label: 'Seats', value: '40 to 60' }]);
  assert.deepEqual(factsOf('commercial', { ...office, seatsMax: 60 }), [{ label: 'Seats', value: '60' }]);
});

test('flatmate details show only for a shared home that is not a PG', () => {
  assert.deepEqual(groupIds({ purpose: 'rent', occupancy: 'flatmates', flatmateRoomType: 'private_room' }), ['flatmate']);
  assert.deepEqual(groupIds({ purpose: 'rent', occupancy: 'whole', flatmateRoomType: 'private_room' }), []);
});

test('locality facts, headline area and card badges read as before', () => {
  assert.deepEqual(localityFacts(listing({ projectName: 'Sample Heights', landmark: ' ' })), [{ label: 'Project', value: 'Sample Heights' }]);
  assert.equal(headlineArea(listing({ builtUpAreaSqft: 1540 })), '1,540 sq.ft');
  assert.equal(headlineArea(listing({ propertyType: 'plot', builtUpAreaSqft: 1540 })), null);
  assert.deepEqual(cardBadges(listing({ possessionStatus: 'ready', propertyAgeYears: 9, reraNumber: 'X' })), [
    'Ready to move',
    'RERA no.',
    '9 years old',
  ]);
});

test('facts, rate and rules moved with the grouping', () => {
  assert.equal(ratePerSqft(listing({ salePricePaise: 4_800_000_00, propertyType: 'plot', plotAreaSqft: 2400 })), 2000);
  assert.deepEqual(listingFacts(listing({ visitAvailability: { days: 'everyday', allDay: true }, listedBy: 'owner' })), [
    { label: 'Visits', value: 'Every day, any time' },
  ]);
  assert.deepEqual(houseRules(listing({ purpose: 'rent', petsAllowed: false })), [{ label: 'Pets', value: 'Not allowed' }]);
});
