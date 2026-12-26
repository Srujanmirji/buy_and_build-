import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import {
  NOT_COUNTED,
  amenitiesLine,
  bedroomsShown,
  countOf,
  countText,
  firstOptions,
  fitsOneRow,
  inOrder,
  labelsOf,
  named,
  reviewLine,
  reviewFacts,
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

const facts = (draft: OwnerListingDraft) => reviewFacts(draft).map((fact) => fact.text);

test('the review reads as the design draws it', () => {
  assert.equal(reviewLine('basics', villa), 'Villa, for sale, resale');
  assert.equal(reviewLine('pricing', villa), '₹1,85,00,000, fixed');
  assert.equal(reviewLine('pricing', { ...villa, priceDisplay: 'negotiable' }), '₹1,85,00,000, negotiable');
  assert.equal(reviewLine('amenities', villa), 'Garden, private terrace, car parking');
  // The size keeps its short forms in capitals, and a place keeps its own.
  assert.equal(reviewLine('details', { ...villa, furnishing: 'semi_furnished' }), '4 BHK, 2,850 sq ft, semi-furnished');
  assert.equal(reviewLine('location', { ...villa, locality: 'Keshwapur', city: 'Hubballi' }), 'Keshwapur, Hubballi');
  assert.deepEqual(facts(villa), ['4 beds', '4 baths', '2,850 sq ft']);
});

test('the review says rent for a rental and never makes up a number', () => {
  const rental: OwnerListingDraft = { ...villa, purpose: 'rent', bathrooms: '', area: '' };
  assert.equal(reviewLine('basics', rental), 'Villa, for rent');
  assert.deepEqual(facts(rental), ['4 beds']);
  assert.deepEqual(facts({ ...rental, bedrooms: '0', bathrooms: '1' }), ['1 RK', '1 bath']);
  assert.deepEqual(facts({ ...EMPTY_DRAFT, category: 'pg', propertyType: 'pg' }), []);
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
});

test('the rules page says what step 6 already has', () => {
  assert.equal(amenitiesLine(villa), 'Garden, private terrace, car parking and 1 more');
  assert.equal(amenitiesLine({ ...villa, amenities: [] }), '');
});

test('answers share a row only where their words fit', () => {
  const options = [{ value: 'a', label: 'Allowed' }, { value: 'b', label: 'Not allowed' }];
  assert.equal(fitsOneRow(options, 412, 1), true);
  assert.equal(fitsOneRow(options, 360, 2), false);
  assert.deepEqual(firstOptions(options, 1, 'b').length, 2);
  assert.equal(named(options, { b: 'No' })[1]?.label, 'No');
});

test('options follow the design, and none is lost', () => {
  const options = ['x', 'y', 'z'].map((value) => ({ value, label: value }));
  assert.deepEqual(inOrder(options, ['z', 'gone', 'x']).map((option) => option.value), ['z', 'x', 'y']);
});
