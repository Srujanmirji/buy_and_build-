import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PublicProvider } from '@buybuild/contracts/types';
import { directoryHeading, interestService, noneListed, providerFacts, providerPlace, rowSpoken, tradeAndPlace, tradeLabel, tradeNoun, tradePlural } from './providerDisplay.ts';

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
  assert.equal(tradeLabel('earthing_testing'), 'Earthing testing');
  assert.equal(tradeLabel('pest_control'), 'Pest control');
});

test('a trade outside the twelve reads as the catalogue says it, never as its code', () => {
  assert.equal(tradeLabel('solar'), 'Solar technician');
  assert.equal(tradeLabel('beuty_makeover'), 'Beauty makeover');
  assert.equal(tradePlural('pest_control_b2b'), 'Pest control for businesses');
  assert.equal(tradePlural('pest-control'), 'Pest control');
  assert.equal(tradeAndPlace(provider({ category: 'lock' })), 'Locksmith, Gokul Road');
});

test('a row says its trade once, whether or not the line under the name has it', () => {
  const facts = '12 years in business, 120 projects';
  const name = 'Hubli Plumbing & Sanitary Works';
  assert.equal(rowSpoken(provider(), tradeAndPlace(provider())), `${name}, Plumber, Gokul Road, ${facts}`);
  assert.equal(rowSpoken(provider(), providerPlace(provider())), `${name}, Plumber, Gokul Road, Hubballi, ${facts}`);
  assert.equal(rowSpoken(provider(), 'Plumber'), `${name}, Plumber, ${facts}`);
  // A place that only begins like the trade is not the trade.
  assert.equal(rowSpoken(provider(), 'Plumbers Lane'), `${name}, Plumber, Plumbers Lane, ${facts}`);
});

test('a trade with no plural of its own is counted in businesses and named beside them', () => {
  assert.equal(directoryHeading({ total: 4, trade: 'solar', city: 'Hubballi', q: '' }), '4 businesses in Hubballi');
  assert.equal(noneListed({ trade: 'lock', district: ' in Dharwad district' }), 'Locksmith: no businesses listed in Dharwad district yet');
  assert.equal(noneListed({ trade: 'plumbers', district: '' }), 'No plumbers listed yet');
  assert.equal(noneListed({ trade: null, district: ' in Hubballi', q: 'tiles' }), 'No businesses for “tiles” listed in Hubballi yet');
});

test('a trade page 2 draws reads as the person who does it, never as its code', () => {
  assert.equal(tradeLabel('painting'), 'Painter');
  assert.equal(tradeLabel('hvac'), 'AC technician');
  assert.equal(tradePlural('masonry'), 'Masons');
  assert.equal(tradePlural('hvac'), 'AC repair');
  assert.equal(tradeNoun('hvac', 4), 'AC technicians');
  assert.equal(tradeNoun('flooring', 1), 'tile layer');
  assert.equal(tradeNoun('solar', 2), 'businesses');
  assert.equal(tradeNoun('solar', 1), 'business');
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
