import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedSearchLabel, webSearchUrl } from './savedSearch.ts';
import { isCramped, searchCardWords } from './savedCards.ts';
import { EMPTY_FILTERS } from './searchFilters.ts';

test('a search card words the kind, place, filters and budget apart', () => {
  const filters = {
    ...EMPTY_FILTERS,
    city: 'Hubballi',
    bedrooms: ['3'],
    budget: '1cr-2.5cr',
    isOwnerOnly: true,
  };
  const words = searchCardWords({
    url: webSearchUrl('sale', filters),
    label: savedSearchLabel('sale', filters),
  });
  assert.equal(words.heading, 'For sale in Hubballi');
  assert.equal(words.details, '3 BHK, owners only');
  assert.equal(words.budget, '₹1 Cr to ₹2.5 Cr');
  assert.equal(words.spoken, 'For sale in Hubballi, 3 BHK, owners only, ₹1 Cr to ₹2.5 Cr');
});

test('a search this app cannot read keeps its own words and has nothing else', () => {
  const words = searchCardWords({ label: 'New projects', url: '/projects' });
  assert.equal(words.heading, 'New projects');
  assert.equal(words.details, '');
  assert.equal(words.spoken, 'New projects');
});

test('a small phone or large text is cramped', () => {
  assert.equal(isCramped(320, 1), true);
  assert.equal(isCramped(360, 1.3), true);
  assert.equal(isCramped(412, 1.5), true);
  assert.equal(isCramped(360, 1), false);
  assert.equal(isCramped(412, 1.2), false);
});
