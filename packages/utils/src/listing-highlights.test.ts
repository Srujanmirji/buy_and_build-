import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicListing } from '@buybuild/contracts/types';
import { officeSpace, pgCharges, pgRoomCards, plotDrawing, stayRules } from './listing-highlights.ts';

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
const pg = (over: Partial<PublicListing> = {}) => listing({ propertyType: 'pg', purpose: 'rent', ...over });

test('PG rooms come cheapest first, with what comes with the bed', () => {
  const cards = pgRoomCards(
    pg({
      pgRoomOptions: [
        { sharing: 1, rentPaise: 1_200_000, hasAttachedBath: true, hasAc: true, bedsAvailable: 2, facilities: ['ac'] },
        { sharing: 3, rentPaise: 650_000, facilities: ['cupboard', 'study_table'], bedsAvailable: 0, depositPaise: 500_000 },
        { sharing: 2, rentPaise: 850_000, hasAttachedBath: true, bedsAvailable: 1 },
      ],
    }),
  );
  assert.deepEqual(
    cards.map(({ sharing, title, rent, details, bedsFree, deposit }) => ({ sharing, title, rent, details, bedsFree, deposit })),
    [
      { sharing: 3, title: 'Triple sharing', rent: '₹6,500', details: 'Cupboard, study table', bedsFree: 'No beds free', deposit: '₹5,000' },
      { sharing: 2, title: 'Twin sharing', rent: '₹8,500', details: 'Attached bathroom', bedsFree: '1 bed free', deposit: null },
      { sharing: 1, title: 'Single room', rent: '₹12,000', details: 'Attached bathroom, AC', bedsFree: '2 beds free', deposit: null },
    ],
  );
  assert.equal(new Set(cards.map((card) => card.key)).size, 3);
});

test('a room that says nothing extra has no details or beds line', () => {
  const [card] = pgRoomCards(pg({ pgRoomOptions: [{ sharing: 2, rentPaise: 850_000 }] }));
  assert.equal(card?.details, null);
  assert.equal(card?.bedsFree, null);
  assert.deepEqual(pgRoomCards(listing({ pgRoomOptions: [{ sharing: 2, rentPaise: 1 }] })), []);
});

test('PG charges name what the rent includes and what is charged on top', () => {
  assert.deepEqual(
    pgCharges(pg({ meals: ['breakfast', 'dinner'], foodCharges: 'included', pgRentIncludes: ['wifi', 'water'], securityDepositPaise: 1_000_000, electricityChargePaise: 50_000, moveInChargePaise: 100_000 })),
    {
      includes: ['Breakfast and dinner', 'Water', 'Wi-Fi'],
      rows: [
        { label: 'Deposit', value: '₹10,000' },
        { label: 'Move-in charge', value: '₹1,000' },
        { label: 'Electricity charge', value: '₹500' },
      ],
    },
  );
});

test('meals charged on top are never listed as included in the rent', () => {
  const charges = pgCharges(pg({ meals: ['lunch'], foodCharges: 'fixed_monthly', foodChargePaise: 300_000, pgRentIncludes: ['electricity'], electricityChargePaise: 50_000 }));
  assert.deepEqual(charges, { includes: ['Electricity'], rows: [{ label: 'Food charges', value: 'Fixed a month, ₹3,000' }] });
  assert.equal(pgCharges(listing()), null);
});

test('meals with no word on what they cost are named, never claimed to be in the rent', () => {
  assert.deepEqual(pgCharges(pg({ meals: ['breakfast', 'dinner'] })), {
    includes: [],
    rows: [{ label: 'Meals', value: 'Breakfast and dinner' }],
  });
});

test('stay rules start with the gate and guests; a sale has none', () => {
  assert.deepEqual(stayRules(pg({ gateClosesAt: '22:30', guestsAllowed: false, nonVegAllowed: false, pgNoticeDays: 30, pgLockInDays: 0, allowedInHouse: ['smoking', 'pets'] })), [
    { label: 'Gate closes at', value: '10:30 pm' },
    { label: 'Overnight guests', value: 'Not allowed' },
    { label: 'Non-veg cooking', value: 'Not allowed' },
    { label: 'Lock-in', value: 'None' },
    { label: 'Notice period', value: '30 days' },
    { label: 'Also allowed', value: 'Smoking' },
  ]);
  assert.deepEqual(stayRules(listing({ guestsAllowed: true })), []);
});

test('a plot is drawn to its sides, falls back to its area, else is not drawn', () => {
  const plot = (over: Partial<PublicListing>) => plotDrawing(listing({ propertyType: 'plot', ...over }));
  assert.deepEqual(plot({ plotLengthFt: 60, plotBreadthFt: 40, plotAreaSqft: 2400, roadWidthFt: 30 }), {
    kind: 'sized',
    lengthFt: 60,
    breadthFt: 40,
    area: '2,400',
    road: '30 ft road',
  });
  assert.deepEqual(plot({ plotLengthFt: 60, plotBreadthFt: 40 }), { kind: 'sized', lengthFt: 60, breadthFt: 40, area: '2,400', road: null });
  assert.deepEqual(plot({ plotLengthFt: 60, plotAreaSqft: 1800 }), { kind: 'area', area: '1,800', road: null });
  assert.equal(plot({ plotLengthFt: 60 }), null);
  assert.equal(plotDrawing(listing({ plotAreaSqft: 1800 })), null);
});

test('office space is seats and the counts the poster gave', () => {
  assert.deepEqual(
    officeSpace(listing({ propertyType: 'commercial_office', seatsMin: 40, seatsMax: 60, cabins: 4, meetingRooms: 0, serviceLifts: 1, sharedWashrooms: 1, passengerLifts: 3 })),
    {
      seats: '40 to 60',
      counts: [
        { value: '4', label: 'Cabins' },
        { value: '1', label: 'Service lift' },
        { value: '1', label: 'Shared washroom' },
        { value: '3', label: 'Passenger lifts' },
      ],
    },
  );
  assert.equal(officeSpace(listing({ propertyType: 'commercial_office' })), null);
  assert.equal(officeSpace(listing({ cabins: 4 })), null);
});
