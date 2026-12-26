import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterLabels } from './filterLabels.ts';
import { COMMERCIAL_TYPES, EMPTY_FILTERS } from './searchFilters.ts';

test('labels follow the Filters page, budget first', () => {
  assert.deepEqual(
    filterLabels('sale', { ...EMPTY_FILTERS, bedrooms: ['4'], budget: '2.5cr-plus' }),
    ['Over ₹2.5 Cr', '4+ BHK'],
  );
});

test('several choices in one group are one filter', () => {
  assert.deepEqual(
    filterLabels('rent', {
      ...EMPTY_FILTERS,
      bedrooms: ['3', '0'],
      propertyTypes: ['villa', 'duplex', 'penthouse'],
    }),
    ['1 RK, 3 BHK', '3 property types'],
  );
});

test('the place, the words and the deal itself are not filters', () => {
  assert.deepEqual(filterLabels('sale', { ...EMPTY_FILTERS, city: 'Hubballi', q: 'park' }), []);
  assert.deepEqual(filterLabels('sale', { ...EMPTY_FILTERS, propertyTypes: COMMERCIAL_TYPES }), []);
  assert.deepEqual(
    filterLabels('rent', { ...EMPTY_FILTERS, propertyTypes: ['pg'], pgFor: 'men', hasMeals: true }),
    ['Meals included', 'For men'],
  );
});

test('one kind of commercial space is a filter', () => {
  assert.deepEqual(filterLabels('sale', { ...EMPTY_FILTERS, propertyTypes: ['warehouse'] }), [
    'Warehouse',
  ]);
});
