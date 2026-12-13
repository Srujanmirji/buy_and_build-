import { describe, expect, test } from 'vitest';
import { EMPTY_DRAFT, newPgRoom, relationshipOf, stepErrors, stepSummary, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';

/**
 * PR 2 of the onboarding rebuild: who is posting (owners, agents and builders
 * all use this form now), new or resale, whole or shared, and the location
 * details that go public or stay private.
 */
const SALE_FLAT: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner' as const,
  purpose: 'sale',
  propertyType: 'apartment',
  pincode: '580029',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '6500000',
  bedrooms: '3',
  area: '1400',
  title: '3 BHK flat for sale in Vidyanagar',
  isOwner: true,
};

describe('who is posting', () => {
  test('the role becomes the relationship the API stores, and an agent must say how they were authorised', () => {
    expect(relationshipOf({ role: 'owner', agentMandate: '' })).toBe('owner');
    expect(relationshipOf({ role: 'builder', agentMandate: '' })).toBe('developer_rep');
    expect(relationshipOf({ role: 'agent', agentMandate: 'exclusive_agent' })).toBe('exclusive_agent');
    expect(relationshipOf({ role: 'agent', agentMandate: '' })).toBe('');

    expect(Object.keys(stepErrors('basics', { ...SALE_FLAT, role: 'agent' }))).toEqual(['agentMandate']);
    expect(stepErrors('basics', { ...SALE_FLAT, role: 'agent', agentMandate: 'authorized_agent' })).toEqual({});
    expect(toFields({ ...SALE_FLAT, role: 'builder' }).relationship).toBe('developer_rep');
  });

  test('each role confirms in its own words', () => {
    expect(stepErrors('amenities', { ...SALE_FLAT, role: 'agent', isOwner: false }).isOwner).toBe(
      'Confirm that the owner authorised you to list it.',
    );
  });
});

describe('what is sent', () => {
  test('new or resale goes with a sale only; whole, shared or flatmate with a home for rent only', () => {
    const sale = toListingRequest(toFields({ ...SALE_FLAT, transactionType: 'resale', occupancy: 'sharing' }));
    expect(sale.transactionType).toBe('resale');
    expect(sale.occupancy).toBeUndefined();

    const rent = toListingRequest(
      toFields({ ...SALE_FLAT, purpose: 'rent', price: '18000', transactionType: 'new', occupancy: 'flatmates' }),
    );
    expect(rent.transactionType).toBeUndefined();
    expect(rent.occupancy).toBe('flatmates');

    const shop = toListingRequest(
      toFields({ ...SALE_FLAT, purpose: 'rent', category: 'commercial', propertyType: 'commercial_shop', occupancy: 'whole' }),
    );
    expect(shop.occupancy).toBeUndefined();
  });

  test('location details are trimmed, blanks are not sent, and the private ones keep their names', () => {
    const request = toListingRequest(
      toFields({
        ...SALE_FLAT,
        projectName: ' Prestige Lakeside ',
        subLocality: 'Shirur Park',
        towerName: '',
        landmark: '  ',
        directions: 'Second left after the bus stop',
        unitNoPrivate: 'B-404',
        exactAddressPrivate: '12, 4th Cross, Vidyanagar',
      }),
    );
    expect(request).toMatchObject({
      projectName: 'Prestige Lakeside',
      subLocality: 'Shirur Park',
      directions: 'Second left after the bus stop',
      unitNoPrivate: 'B-404',
      exactAddressPrivate: '12, 4th Cross, Vidyanagar',
    });
    expect(request.towerName).toBeUndefined();
    expect(request.landmark).toBeUndefined();
  });
});

test('a finished step reads back in one line', () => {
  expect(stepSummary('basics', { ...SALE_FLAT, transactionType: 'resale' })).toBe('Owner · Sell · Flat / Apartment · Resale');
  expect(stepSummary('location', { ...SALE_FLAT, projectName: 'Prestige Lakeside' })).toBe(
    'Prestige Lakeside · Vidyanagar · Dharwad',
  );
  expect(stepSummary('details', SALE_FLAT)).toBe('3 BHK · 1,400 sq ft');
  expect(stepSummary('details', { ...SALE_FLAT, furnishing: 'semi_furnished' })).toBe('3 BHK · 1,400 sq ft · Semi-furnished');
  expect(stepSummary('pricing', { ...SALE_FLAT, priceDisplay: 'negotiable' })).toBe('₹65,00,000 · Negotiable');
  expect(stepSummary('pricing', { ...SALE_FLAT, purpose: 'rent', price: '18000', deposit: '50000' })).toBe(
    '₹18,000 a month · Deposit ₹50,000',
  );
  expect(stepSummary('amenities', SALE_FLAT)).toBe('');
});

test('a PG with no name still reads back who it is for and its rooms', () => {
  const pg: OwnerListingDraft = {
    ...EMPTY_DRAFT,
    purpose: 'rent',
    category: 'pg',
    propertyType: 'pg',
    pgFor: 'women',
    pgRooms: [newPgRoom('1'), newPgRoom('2')],
  };

  expect(stepSummary('details', pg)).toBe('Women · 2 kinds of room');
  expect(stepSummary('details', { ...pg, pgName: 'Sri Sai PG', pgRooms: [newPgRoom('2')] })).toBe('Sri Sai PG · Women · 1 kind of room');
});
