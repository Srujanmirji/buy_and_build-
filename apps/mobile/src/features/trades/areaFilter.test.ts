import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaGroups, areaParams, areaPlace, pickedAreas, toggleArea, noAreaWords } from './areaFilter.ts';
import { providerSearchPath } from './providerSearch.ts';

const two = 'Hubballi Keshwapur,Hubballi Vidyanagar';

test('areas in the route count only in the district they were chosen in', () => {
  assert.deepEqual(pickedAreas(two, 'Dharwad', 'Dharwad'), [
    'Hubballi Keshwapur',
    'Hubballi Vidyanagar',
  ]);
  // A new pincode, "all areas", or a link with nothing to tie them to.
  assert.deepEqual(pickedAreas(two, 'Dharwad', 'Belagavi'), []);
  assert.deepEqual(pickedAreas(two, 'Dharwad', null), []);
  assert.deepEqual(pickedAreas(two, undefined, 'Dharwad'), []);
  assert.deepEqual(pickedAreas(' , ', 'Dharwad', 'Dharwad'), []);
});

test('the route keeps the choice with its district, and nothing once cleared', () => {
  assert.deepEqual(areaParams(['A', 'B'], 'Dharwad'), { areas: 'A,B', areasIn: 'Dharwad' });
  assert.deepEqual(areaParams([], 'Dharwad'), { areas: '', areasIn: '' });
});

test('the search sends the areas with their district, never without one', () => {
  const sent = (city: string | null) =>
    new URLSearchParams(
      providerSearchPath({ trade: null, city, areas: ['Hubballi Keshwapur', 'Saptapur'] }).split(
        '?',
      )[1],
    ).get('area');
  assert.equal(sent('Dharwad'), 'Hubballi Keshwapur,Saptapur');
  assert.equal(sent(null), null);
});

test('ticking adds and removes, and stops at what the API takes', () => {
  assert.deepEqual(toggleArea(['A'], 'B'), ['A', 'B']);
  assert.deepEqual(toggleArea(['A', 'B'], 'A'), ['B']);
  const full = ['x'.repeat(1999)];
  assert.deepEqual(toggleArea(full, 'B'), full);
  const fifty = Array.from({ length: 50 }, (_, index) => `Area ${index}`);
  assert.deepEqual(toggleArea(fifty, 'One more'), fifty);
  assert.equal(toggleArea(fifty, 'Area 0').length, 49);
  // A hand-written link cannot ask for more than the API takes either.
  assert.equal(pickedAreas([...fifty, 'One more'].join(','), 'Dharwad', 'Dharwad').length, 50);
});

test('chosen areas stand first and stay in sight while the others are searched', () => {
  const all = ['Dharwad Saptapur', 'Hubballi Keshwapur', 'Hubballi Vidyanagar'];
  assert.deepEqual(areaGroups(all, ['Hubballi Vidyanagar'], ' sapta '), {
    chosen: ['Hubballi Vidyanagar'],
    others: ['Dharwad Saptapur'],
  });
  assert.deepEqual(areaGroups(all, [], '').others, all);
  // Chosen from a link and not in the list: still shown, so it can be unticked.
  assert.deepEqual(areaGroups(all, ['Gone'], '').chosen, ['Gone']);
});

test('the heading names one area, counts several, and otherwise the district', () => {
  assert.equal(areaPlace('Dharwad', []), 'Dharwad');
  assert.equal(areaPlace('Dharwad', ['Dharwad Saptapur']), 'Dharwad Saptapur');
  assert.equal(areaPlace('Dharwad', ['A', 'B']), '2 areas of Dharwad');
  assert.equal(areaPlace(null, []), null);
});

test('a district that lists only its nearest 200 does not say an area does not exist', () => {
  assert.equal(noAreaWords(' Kusugal ', 40), 'No area matches “Kusugal”.');
  assert.match(noAreaWords('Kusugal', 200), /Only the 200 nearest areas are listed/);
});
