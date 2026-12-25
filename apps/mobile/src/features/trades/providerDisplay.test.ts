import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicProvider } from '@buybuild/contracts/types';
import { directoryHeading, interestService, providerFacts, providerPlace, tradeAndPlace, tradeLabel, tradeNoun, tradePlural } from './providerDisplay.ts';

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

test('a trade this version does not know reads as words, not as a code', () => {
  assert.equal(tradeLabel('solar'), 'Solar');
  assert.equal(tradeLabel('pest_control'), 'Pest control');
});

test('a trade page 2 draws reads as the person who does it, never as its code', () => {
  assert.equal(tradeLabel('painting'), 'Painter');
  assert.equal(tradeLabel('hvac'), 'AC technician');
  assert.equal(tradePlural('masonry'), 'Masons');
  assert.equal(tradePlural('hvac'), 'AC repair');
  assert.equal(tradeNoun('hvac', 4), 'AC technicians');
  assert.equal(tradeNoun('flooring', 1), 'tile layer');
  assert.equal(tradeNoun('solar', 2), 'solar');
  assert.equal(tradeNoun(null, 2), 'businesses');
});

test('the heading counts what is listed, by trade, words and place', () => {
  const all = { total: 4, trade: null, city: null, q: '' };
  assert.equal(directoryHeading({ ...all, trade: 'contractors', city: 'Hubballi' }), '4 contractors in Hubballi');
  assert.equal(directoryHeading({ ...all, total: 1, trade: 'plumbers' }), '1 plumber');
  assert.equal(directoryHeading({ ...all, q: 'tiles', city: 'Hubballi' }), '4 businesses for “tiles” in Hubballi');
  assert.equal(directoryHeading({ ...all, total: 1 }), '1 business');
});

test('a row names the trade and the locality, or the city when there is none', () => {
  assert.equal(tradeAndPlace(provider()), 'Plumber, Gokul Road');
  assert.equal(tradeAndPlace(provider({ locality: ' ' })), 'Plumber, Hubballi');
  assert.equal(tradePlural('interior_designers'), 'Interior designers');
});

test('interest names the trade as the website does, so the owner’s counts add up', () => {
  assert.equal(interestService('plumbers'), 'Plumbers');
  assert.equal(interestService('painting'), 'Painting');
  assert.equal(interestService('all_packers_and_movers'), 'All packers and movers');
  // Two words for one trade would be two lines in the owner's counts. Screens show tradePlural instead.
  assert.equal(interestService('hvac'), 'Hvac');
});
