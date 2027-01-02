import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, newPgRoom, stepErrors, type OwnerListingDraft } from './post-property.ts';

const FLAT: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'owner', category: 'residential', propertyType: 'apartment' };
const priceError = (purpose: 'rent' | 'sale', price: string) => stepErrors('pricing', { ...FLAT, purpose, price }).price;

test('rent stops at 1 crore rupees a month, a sale price at 1,000 crore', () => {
  assert.equal(priceError('rent', '1,00,00,000'), undefined);
  assert.equal(priceError('rent', '10000000.01'), 'Enter a monthly rent of up to ₹1 crore.');
  assert.equal(priceError('sale', '10000000000'), undefined);
  assert.equal(priceError('sale', '10000000001'), 'Enter an asking price of up to ₹1,000 crore.');
});

test('a PG bed has the same highest rent', () => {
  const pg = (rent: string) =>
    stepErrors('details', { ...FLAT, purpose: 'rent', category: 'pg', propertyType: 'pg', pgRooms: [{ ...newPgRoom(), rent }] }).pgRooms;
  assert.equal(pg('10000000'), undefined);
  assert.equal(pg('10000001'), 'Enter a monthly rent of up to ₹1 crore.');
});
