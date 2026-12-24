import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import {
  NOT_COUNTED,
  addedValue,
  availableValue,
  bedroomsShown,
  countOf,
  countText,
  inOrder,
  labelsOf,
  parkingValue,
  photoTileRows,
  reviewLine,
  reviewStats,
  yearsValue,
} from './rowValues.ts';

const villa: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner',
  purpose: 'sale',
  propertyType: 'villa',
  transactionType: 'resale',
  bedrooms: '4',
  bathrooms: '4',
  area: '2,850',
  price: '1,85,00,000',
  priceDisplay: 'fixed',
  amenities: ['car_parking', 'garden', 'high_ceiling', 'terrace'],
};

test('the review reads as the design draws it', () => {
  assert.equal(reviewLine('basics', villa), 'Villa, for sale, resale');
  assert.equal(reviewLine('pricing', villa), '₹1,85,00,000, fixed');
  assert.equal(reviewLine('pricing', { ...villa, priceDisplay: 'negotiable' }), '₹1,85,00,000, negotiable');
  assert.equal(reviewLine('amenities', villa), 'Garden, private terrace, car parking');
  // The size keeps its short forms in capitals, and a place keeps its own.
  assert.equal(reviewLine('details', { ...villa, furnishing: 'semi_furnished' }), '4 BHK, 2,850 sq ft, semi-furnished');
  assert.equal(reviewLine('location', { ...villa, locality: 'Keshwapur', city: 'Hubballi' }), 'Keshwapur, Hubballi');
  assert.deepEqual(reviewStats(villa), [
    { value: '4', label: 'Bedrooms' },
    { value: '4', label: 'Bathrooms' },
    { value: '2,850', label: 'Square feet' },
  ]);
});

test('the review says rent for a rental and never makes up a number', () => {
  const rental: OwnerListingDraft = { ...villa, purpose: 'rent', bathrooms: '', area: '' };
  assert.equal(reviewLine('basics', rental), 'Villa, for rent');
  assert.deepEqual(reviewStats(rental), [{ value: '4', label: 'Bedrooms' }]);
  assert.deepEqual(reviewStats({ ...EMPTY_DRAFT, category: 'pg', propertyType: 'pg' }), []);
});

test('a count with no answer is not a nought, and can be taken away again', () => {
  assert.equal(countOf(''), NOT_COUNTED);
  assert.equal(countOf('0'), 0);
  assert.equal(countText('', 0), '1');
  assert.equal(countText('1', 2), '2');
  assert.equal(countText('1', 0), '0');
  assert.equal(countText('0', -1), '');
  assert.deepEqual(['0', '4', '9'].map(bedroomsShown), ['1 RK', '4', '9+']);
});

test('rows show the answer in a few words', () => {
  const options = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
    { value: 'c', label: 'C' },
  ];
  assert.equal(labelsOf(options, []), '');
  assert.equal(labelsOf(options, ['b']), 'B');
  assert.equal(labelsOf(options, ['c', 'a']), 'A + 1 more');
  assert.equal(parkingValue({ parking: 'both', coveredParking: '1', openParking: '1' }), '2 cars');
  assert.equal(parkingValue({ parking: 'four_wheeler', coveredParking: '', openParking: '' }), 'Car');
  assert.equal(parkingValue({ parking: 'two_wheeler', coveredParking: '2', openParking: '' }), 'Bike');
  assert.equal(availableValue('2026-12-24', '2026-12-24'), 'Now');
  assert.equal(availableValue('2027-01-15', '2026-12-24'), '15 Jan 2027');
  assert.equal(availableValue('2027-1', '2026-12-24'), '2027-1');
  assert.deepEqual(['', '0', '1', '4'].map(yearsValue), ['', 'New', '1 year', '4 years']);
  assert.equal(addedValue(EMPTY_DRAFT, ['roadWidth', 'openSides', 'hasSimilarUnits']), '');
  assert.equal(addedValue({ ...EMPTY_DRAFT, hasSimilarUnits: true }, ['roadWidth', 'hasSimilarUnits']), 'Added');
});

test('options follow the design, and none is lost', () => {
  const options = ['x', 'y', 'z'].map((value) => ({ value, label: value }));
  assert.deepEqual(inOrder(options, ['z', 'gone', 'x']).map((option) => option.value), ['z', 'x', 'y']);
});

test('photos sit one, two, then three to a row', () => {
  assert.deepEqual(photoTileRows(1), [[0]]);
  assert.deepEqual(photoTileRows(2), [[0], [1]]);
  assert.deepEqual(photoTileRows(6), [[0], [1, 2], [3, 4, 5]]);
  assert.deepEqual(photoTileRows(7), [[0], [1, 2], [3, 4, 5], [6]]);
});
