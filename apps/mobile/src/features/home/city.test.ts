import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlaceSuggestion } from '@buybuild/contracts/types';
import { OFFLINE_MESSAGE } from '../../lib/network.ts';
import { citySearchStatus, cityDetail, isCityAddress, isSameCity, noHomesLine, popularCities, resolveCity, suggestQuery, suggestedCities } from './city.ts';

const DHARWAD = { name: 'Dharwad', slug: 'dharwad', total: 40 };
const NAVI = { name: 'Navi Mumbai', slug: 'navi-mumbai', total: 12 };
const PUNE = { name: 'Pune', state: 'Maharashtra' };

const suggestion = (district: string, state: string, label: string, city?: string): PlaceSuggestion => ({
  pincode: '411001',
  district,
  state,
  isDeliverable: false,
  label,
  ...(city === undefined ? {} : { city }),
});

test('a chosen city stays chosen when the list does not have it', () => {
  assert.deepEqual(resolveCity(undefined, PUNE, [DHARWAD, NAVI]), { ...PUNE, slug: null });
  assert.deepEqual(resolveCity(undefined, PUNE, undefined), { ...PUNE, slug: null });
});

test('a listed city carries its page address, and only a listed one', () => {
  assert.equal(resolveCity(undefined, { name: 'navi mumbai', state: null }, [NAVI]).slug, 'navi-mumbai');
});

test('the busiest city is only for someone who never chose one', () => {
  assert.equal(resolveCity(undefined, null, [NAVI, DHARWAD]).name, 'Navi Mumbai');
  assert.equal(resolveCity(undefined, null, []).name, 'Dharwad');
  assert.equal(resolveCity(undefined, null, undefined).slug, null);
});

test('a city in the address wins, whether it is listed or not', () => {
  assert.equal(resolveCity('navi-mumbai', PUNE, [DHARWAD, NAVI]).name, 'Navi Mumbai');
  assert.deepEqual(resolveCity('new-town', PUNE, [DHARWAD]), { name: 'New Town', state: null, slug: null });
  assert.deepEqual(resolveCity('pune', PUNE, [DHARWAD]), { ...PUNE, slug: null });
  // Not a city's address: ignored.
  assert.equal(resolveCity('<b>', PUNE, [DHARWAD]).name, 'Pune');
  assert.equal(resolveCity('x'.repeat(81), PUNE, [DHARWAD]).name, 'Pune');
});

test('only an address that names a city may become the choice', () => {
  for (const address of ['pune', 'navi-mumbai', 'New Town']) assert.equal(isCityAddress(address), true, address);
  for (const junk of [undefined, '', '<b>', '-', 'x'.repeat(81)]) assert.equal(isCityAddress(junk), false, junk);
});

test('a link to the chosen city keeps its state, listed or not', () => {
  assert.deepEqual(resolveCity('navi-mumbai', { name: 'Navi Mumbai', state: 'Maharashtra' }, [NAVI]), {
    name: 'Navi Mumbai',
    state: 'Maharashtra',
    slug: 'navi-mumbai',
  });
});

test('popular cities are the listed ones with their real counts, else the launch cities with none', () => {
  assert.deepEqual(popularCities([NAVI]), [{ name: 'Navi Mumbai', state: null, slug: 'navi-mumbai', total: 12 }]);
  for (const places of [undefined, []]) {
    assert.deepEqual(popularCities(places).map((city) => [city.name, city.total]), [['Dharwad', null], ['Hubballi', null]]);
  }
});

test('only words the server can answer are asked', () => {
  assert.equal(suggestQuery('  pu '), 'pu');
  assert.equal(suggestQuery('p'), null);
  assert.equal(suggestQuery('5800'), null);
  assert.equal(suggestQuery('580001'), '580001');
  assert.equal(suggestQuery('5800011'), null);
  assert.equal(suggestQuery('a'.repeat(200))?.length, 80);
});

test('suggestions become one row for each city, never the raw label', () => {
  const found = suggestedCities(
    [
      suggestion('Pune', 'Maharashtra', 'Pune, Maharashtra', 'Pune'),
      suggestion('Pune', 'Maharashtra', 'Kothrud, Pune, Maharashtra'),
      suggestion('Aurangabad', 'Bihar', 'Aurangabad, Bihar'),
      suggestion('Thane', 'Maharashtra', '400703 — Navi Mumbai, Maharashtra', 'Navi Mumbai'),
    ],
    [NAVI],
  );
  assert.deepEqual(found, [
    { name: 'Pune', state: 'Maharashtra', slug: null, total: null },
    { name: 'Aurangabad', state: 'Bihar', slug: null, total: null },
    { name: 'Navi Mumbai', state: 'Maharashtra', slug: 'navi-mumbai', total: 12 },
  ]);
});

test('the search says where it is', () => {
  const status = (typed: string, asked: string | null, found?: number, error: unknown = null) =>
    citySearchStatus({ typed, asked, found, error });
  assert.equal(status('', null), 'idle');
  assert.equal(status('p', null), 'idle');
  // Still waiting for typing to pause: never "nothing found" for the words before.
  assert.equal(status('pune', 'pu', 0), 'loading');
  assert.equal(status('pune', 'pune'), 'loading');
  assert.equal(status('pune', 'pune', 0), 'empty');
  assert.equal(status('pune ', 'pune', 2), 'results');
  assert.equal(status('pune', 'pune', undefined, new Error('boom')), 'error');
  assert.equal(status('pune', 'pune', undefined, new TypeError(OFFLINE_MESSAGE)), 'offline');
  // An old answer stays on screen when a refetch fails.
  assert.equal(status('pune', 'pune', 2, new TypeError(OFFLINE_MESSAGE)), 'results');
});

test('a row says the state and, where counted, how many properties', () => {
  assert.equal(cityDetail({ name: 'Pune', state: 'Maharashtra', slug: null, total: null }), 'Maharashtra');
  assert.equal(cityDetail({ name: 'Pune', state: 'Maharashtra', slug: 'pune', total: 12 }), 'Maharashtra, 12 properties');
  assert.equal(cityDetail({ name: 'Pune', state: null, slug: 'pune', total: 1 }), '1 property');
  assert.equal(cityDetail({ name: 'Pune', state: null, slug: null, total: null }), undefined);
});

test('the chosen row is the same name, and the same state when both say one', () => {
  assert.equal(isSameCity(PUNE, { name: 'pune', state: null }), true);
  assert.equal(isSameCity({ name: 'Aurangabad', state: 'Bihar' }, { name: 'Aurangabad', state: 'Maharashtra' }), false);
  assert.equal(isSameCity(PUNE, { name: 'Goa', state: null }), false);
});

test('a city with nothing for a deal says so in that deal\u2019s words', () => {
  assert.equal(noHomesLine('buy', 'Goa'), 'No properties for sale in Goa yet');
  assert.equal(noHomesLine('pg', 'Goa'), 'No PGs in Goa yet');
});

test('the popular list is short enough for a sheet', () => {
  const places = Array.from({ length: 30 }, (_, index) => ({ name: `City ${index}`, slug: `city-${index}`, total: 30 - index }));
  const popular = popularCities(places);
  assert.equal(popular.length, 12);
  assert.equal(popular[0]?.name, 'City 0');
});
