import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicProvider } from '@buybuild/contracts/types';
import { mergeProviderPages, providerFacts, providerPlace, tradeLabel } from './providerDisplay.ts';

const provider = (over: Partial<PublicProvider> = {}): PublicProvider => ({
  id: 'p1',
  listingCode: 'srv-102',
  businessName: 'Hubli Plumbing & Sanitary Works',
  category: 'plumbers',
  locality: 'Gokul Road',
  city: 'Hubballi',
  experienceYears: 12,
  projectsCompleted: 120,
  ratingCount: 40,
  averageRating: 4.8,
  isVerified: false,
  ...over,
});

test('the track record shows what the provider declared', () => {
  assert.deepEqual(providerFacts(provider()), ['12 years in business', '120 projects']);
});

test('one is not pluralised, and zero is not a fact', () => {
  assert.deepEqual(providerFacts(provider({ experienceYears: 1, projectsCompleted: 1 })), [
    '1 year in business',
    '1 project',
  ]);
  // A new business with nothing declared shows nothing, not "0 projects".
  assert.deepEqual(providerFacts(provider({ experienceYears: 0, projectsCompleted: 0 })), []);
});

test('ratings never appear, even when the row has them', () => {
  // No review can be written yet, so any rating in the data is seed data.
  const facts = providerFacts(provider({ ratingCount: 62, averageRating: 5 })).join(' ');
  assert.doesNotMatch(facts, /★|review|rating/i);
});

test('the place is the locality and the city', () => {
  assert.equal(providerPlace(provider()), 'Gokul Road, Hubballi');
  assert.equal(providerPlace(provider({ locality: '' })), 'Hubballi');
});

test('every trade the API can send has a label', () => {
  for (const id of ['architects', 'plumbers', 'electricians', 'contractors'] as const) {
    assert.notEqual(tradeLabel(id), id, id);
  }
});

const coded = (listingCode: string) => ({ listingCode }) as PublicProvider;

test('pages join into one list, and the next page starts after what was fetched', () => {
  const merged = mergeProviderPages([
    { items: [coded('A'), coded('B')], total: 5 },
    { items: [coded('C'), coded('D')], total: 5 },
  ]);

  assert.deepEqual(merged.items.map((item) => item.listingCode), ['A', 'B', 'C', 'D']);
  assert.equal(merged.nextOffset, 4);
});

test('a business pushed onto the next page by a new one is shown once', () => {
  const merged = mergeProviderPages([
    { items: [coded('A'), coded('B')], total: 4 },
    { items: [coded('B'), coded('C')], total: 4 },
  ]);

  assert.deepEqual(merged.items.map((item) => item.listingCode), ['A', 'B', 'C']);
  assert.equal(merged.nextOffset, null, 'four fetched of four: nothing left');
});

test('everything loaded, or an empty page, means no next page', () => {
  assert.equal(mergeProviderPages([{ items: [coded('A')], total: 1 }]).nextOffset, null);
  assert.equal(mergeProviderPages([{ items: [], total: 3 }]).nextOffset, null);
  assert.equal(mergeProviderPages([]).nextOffset, null);
});
