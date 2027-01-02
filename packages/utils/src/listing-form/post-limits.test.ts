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

test('an area takes any script and ordinary punctuation, but no emoji', () => {
  const areaError = (locality: string) => stepErrors('location', { ...FLAT, pincode: '580021', city: 'Hubballi', locality }).locality;
  for (const area of [
    'Vidyanagar',
    'ವಿದ್ಯಾನಗರ',
    'ರಾಜ್\u200Cಕುಮಾರ್ ರಸ್ತೆ',
    'विद्यानगर',
    'क्\u200Dष नगर',
    'Sector #12, 3rd Cross & Main Rd. / Phase-2 (East) ©®™',
  ]) {
    assert.equal(areaError(area), undefined, area);
  }
  for (const area of ['Vidyanagar 🏠', '🇮🇳 Colony', 'Block 1\uFE0F\u20E3', 'Heart ❤️ Road', 'Nagar 👍🏽', 'Nagar 🏽']) {
    assert.equal(areaError(area), 'Remove the emoji from the area name.', area);
  }
});

test('six digits that are no pincode are not asked for six digits', () => {
  const pincodeError = (pincode: string) => stepErrors('location', { ...FLAT, pincode, locality: 'Vidyanagar' }).pincode;
  assert.equal(pincodeError('58002'), 'Enter the 6-digit pincode.');
  assert.equal(pincodeError('000000'), 'We could not find that pincode. Check it and try again.');
  assert.equal(pincodeError('012345'), 'We could not find that pincode. Check it and try again.');
});
