import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, stepProblem, suggestedTitle, toRequest } from './postDraft.ts';

const ready = {
  ...EMPTY_DRAFT,
  relationship: 'owner' as const,
  locality: 'Vidyanagar',
  city: 'Dharwad',
  state: 'Karnataka',
  bedrooms: 2,
  price: '28,000',
  deposit: '56000',
  title: '2 BHK flat in Vidyanagar',
};

test('nobody passes the first step without saying who they are', () => {
  assert.equal(stepProblem(0, EMPTY_DRAFT), 'Choose who you are.');
  assert.equal(stepProblem(0, ready), null);
});

test('each step checks only its own fields', () => {
  assert.equal(stepProblem(1, { ...ready, pincode: '12345' }), 'A pincode is six digits, or leave it empty.');
  assert.equal(stepProblem(2, { ...ready, price: '' }), 'Enter the monthly rent in rupees.');
  assert.equal(stepProblem(3, { ...ready, title: 'Flat' }), 'Give the listing a title people will recognise.');
  assert.equal(stepProblem(4, EMPTY_DRAFT), null);
});

test('the title is suggested from the earlier steps', () => {
  assert.equal(suggestedTitle(ready), '2 BHK flat in Vidyanagar');
  assert.equal(suggestedTitle({ ...ready, propertyType: 'plot' }), 'Plot in Vidyanagar');
});

test('the request carries money in paise and leaves unset fields off', () => {
  const request = toRequest(ready);
  assert.equal(request.monthlyRentPaise, 2_800_000);
  assert.equal(request.securityDepositPaise, 5_600_000);
  assert.equal(request.salePricePaise, undefined);
  assert.ok(!('pincode' in request));
  assert.ok(!('furnishing' in request));
});

test('a plot sends no rooms, and a sale no deposit or tenant rules', () => {
  const request = toRequest({ ...ready, purpose: 'sale', propertyType: 'plot', tenants: ['family'] });
  assert.equal(request.salePricePaise, 2_800_000);
  assert.ok(!('bedrooms' in request));
  assert.ok(!('securityDepositPaise' in request));
  assert.ok(!('preferredTenants' in request));
});
