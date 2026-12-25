import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProviderInterestSummary } from '@buybuild/contracts/types';
import { areaShare, askedThisWeek, hasNoInterest, people, workAsked } from './ownerInterest.ts';

const business = { category: 'hvac', alsoCategories: [] };

const summary = (over: Partial<ProviderInterestSummary> = {}): ProviderInterestSummary => ({
  thisMonth: 0,
  lastMonth: 0,
  thisWeek: 0,
  today: 0,
  topService: null,
  topArea: null,
  areas: [],
  recent: [],
  ...over,
});

test('work asked for reads in the words the customer chose it by', () => {
  assert.equal(workAsked('Hvac', business).label, 'AC repair');
  assert.equal(workAsked('Hvac', business).trade, 'hvac');
});

test('work the business no longer lists is shown as it was sent, under its own trade', () => {
  assert.deepEqual(workAsked('Roof gardens', business), { label: 'Roof gardens', trade: 'hvac' });
});

test('a phone number typed into the work asked for is never shown', () => {
  assert.doesNotMatch(workAsked('call 98450 12345', business).label, /98450/);
});

test('people are counted in words that read', () => {
  assert.equal(people(1), '1 person');
  assert.equal(people(0), '0 people');
  assert.equal(people(8), '8 people');
});

test('the largest area fills its bar and the rest share it', () => {
  assert.equal(
    areaShare(9, [
      { name: 'Hubballi', count: 9 },
      { name: 'Dharwad', count: 3 },
    ]),
    100,
  );
  assert.equal(
    areaShare(3, [
      { name: 'Hubballi', count: 9 },
      { name: 'Dharwad', count: 3 },
    ]),
    33,
  );
  assert.equal(areaShare(0, []), 0);
});

test('this week keeps the last seven calendar days only', () => {
  const now = new Date(2026, 11, 25, 12);
  const at = (day: number) => ({
    service: 'Hvac',
    area: null,
    createdAt: new Date(2026, 11, day, 12).toISOString(),
  });
  const recent = [at(25), at(19), at(18)];
  assert.deepEqual(askedThisWeek(recent, now), [at(25), at(19)]);
});

test('nothing to show only when nobody asked this month or last', () => {
  assert.equal(hasNoInterest(summary()), true);
  assert.equal(hasNoInterest(summary({ lastMonth: 2 })), false);
  assert.equal(hasNoInterest(summary({ thisMonth: 1 })), false);
});
