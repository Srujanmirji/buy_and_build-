import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedSearchLabel, webSearchUrl } from './savedSearch.ts';
import { cardRows, isCramped, searchCardWords } from './savedCards.ts';
import { COMMERCIAL_TYPES, EMPTY_FILTERS } from './searchFilters.ts';

const shapes = (items: string[], hasLead: boolean) => cardRows(items, hasLead).map((row) => [row.shape, row.items.join('+')]);

test('cards go one large, then pairs, then whatever is left alone', () => {
  assert.deepEqual(shapes([], true), []);
  assert.deepEqual(shapes(['a'], true), [['lead', 'a']]);
  assert.deepEqual(shapes(['a', 'b', 'c'], true), [['lead', 'a'], ['pair', 'b+c']]);
  assert.deepEqual(shapes(['a', 'b', 'c', 'd'], true), [['lead', 'a'], ['pair', 'b+c'], ['tail', 'd']]);
});

test('with nothing fit to lead, the pairs start at the top', () => {
  assert.deepEqual(shapes(['a', 'b', 'c'], false), [['pair', 'a+b'], ['tail', 'c']]);
});

test('a search card words the kind, place, filters and budget apart', () => {
  const filters = { ...EMPTY_FILTERS, city: 'Hubballi', bedrooms: ['3'], budget: '1cr-2.5cr', isOwnerOnly: true };
  const words = searchCardWords({ url: webSearchUrl('sale', filters), label: savedSearchLabel('sale', filters) });
  assert.equal(words.heading, 'For sale in Hubballi');
  assert.equal(words.stacked, 'For sale\nin Hubballi');
  assert.equal(words.details, '3 BHK, owners only');
  assert.equal(words.budget, '₹1 Cr to ₹2.5 Cr');
  assert.equal(words.spoken, 'For sale in Hubballi, 3 BHK, owners only, ₹1 Cr to ₹2.5 Cr');
});

test('a search this app cannot read keeps its own words and has nothing else', () => {
  const words = searchCardWords({ label: 'New projects', url: '/projects' });
  assert.equal(words.stacked, 'New projects');
  assert.equal(words.details, '');
  assert.equal(words.spoken, 'New projects');
});

test('only a search that can find nothing but homes offers to "See homes"', () => {
  const open = (purpose: 'sale' | 'rent', patch: Partial<typeof EMPTY_FILTERS>) => {
    const filters = { ...EMPTY_FILTERS, ...patch };
    return searchCardWords({ url: webSearchUrl(purpose, filters), label: savedSearchLabel(purpose, filters) }).openLabel;
  };
  // Untyped, so plots and shops for sale come back too.
  assert.equal(open('sale', {}), 'See listings');
  assert.equal(open('sale', { city: 'Hubballi' }), 'See listings');
  // Only a home has bedrooms.
  assert.equal(open('sale', { bedrooms: ['3'] }), 'See homes');
  assert.equal(open('rent', { bedrooms: ['0', '4'] }), 'See homes');
  assert.equal(open('rent', { propertyTypes: ['apartment'] }), 'See homes');
  assert.equal(open('sale', { propertyTypes: ['plot', 'agricultural'] }), 'See listings');
  assert.equal(open('sale', { propertyTypes: ['agricultural'] }), 'See listings');
  assert.equal(open('sale', { propertyTypes: COMMERCIAL_TYPES }), 'See listings');
  // Commercial for rent has no website tab, so only the label says what was searched.
  assert.equal(open('rent', { propertyTypes: COMMERCIAL_TYPES }), 'See listings');
  assert.equal(open('rent', { propertyTypes: ['apartment', 'commercial_shop'] }), 'See listings');
  assert.equal(searchCardWords({ label: 'New projects', url: '/projects' }).openLabel, 'See listings');
});

test('a small phone or large text gets one card to a row', () => {
  assert.equal(isCramped(320, 1), true);
  assert.equal(isCramped(360, 1.3), true);
  assert.equal(isCramped(412, 1.5), true);
  assert.equal(isCramped(360, 1), false);
  assert.equal(isCramped(412, 1.2), false);
  assert.deepEqual(cardRows(['a', 'b', 'c'], true, true), [
    { shape: 'tail', items: ['a'] },
    { shape: 'tail', items: ['b'] },
    { shape: 'tail', items: ['c'] },
  ]);
});
