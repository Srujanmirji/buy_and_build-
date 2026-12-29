import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BuyerRequirementForSeller } from '@buybuild/contracts/types';
import {
  BOARD_PAGE_SIZE,
  NO_BOARD_FILTERS,
  boardQuery,
  hasBoardFilters,
  applyAnswered,
  boardFilters,
  mergeBoardPages,
  looserFilters,
  noMatchWords,
} from './board.ts';

const item = (id: string): BuyerRequirementForSeller => ({
  id,
  intent: 'buy',
  propertyTypes: ['apartment'],
  city: 'Pune',
  localities: [],
  bedrooms: [],
  furnishing: [],
  hasResponded: false,
  buyerPhone: null,
  createdAt: '2026-12-01T00:00:00Z',
});

test('the first page asks for the page size and leaves empty filters out', () => {
  assert.equal(boardQuery(NO_BOARD_FILTERS, 0), `?limit=${BOARD_PAGE_SIZE}`);
  assert.equal(
    boardQuery({ city: ' Pune ', intent: 'rent', propertyType: 'villa' }, 40),
    `?city=Pune&intent=rent&propertyType=villa&limit=${BOARD_PAGE_SIZE}&offset=40`,
  );
  assert.ok(!hasBoardFilters(NO_BOARD_FILTERS));
  assert.ok(hasBoardFilters({ ...NO_BOARD_FILTERS, city: 'x' }));
});

test('pages merge in order, drop a repeat, and say where the next page starts', () => {
  const merged = mergeBoardPages([
    { items: [item('a'), item('b')], total: 5 },
    { items: [item('b'), item('c')], total: 5 },
  ]);
  assert.deepEqual(merged.items.map((entry) => entry.id), ['a', 'b', 'c']);
  // The server handed out four, so the next page starts at four, not three.
  assert.equal(merged.nextOffset, 4);
});

test('paging goes on past a page of only repeats, and stops on an empty page', () => {
  const repeats = mergeBoardPages([
    { items: [item('a'), item('b')], total: 9 },
    { items: [item('a'), item('b')], total: 9 },
  ]);
  assert.equal(repeats.nextOffset, 4);
  assert.equal(mergeBoardPages([{ items: [item('a')], total: 9 }, { items: [], total: 9 }]).nextOffset, null);
});

test('there is no next page when all are loaded', () => {
  assert.equal(mergeBoardPages([{ items: [item('a')], total: 1 }]).nextOffset, null);
  assert.deepEqual(mergeBoardPages([]), { items: [], total: 0, nextOffset: null });
});

test('responding marks the card answered and keeps a number only if the API returned one', () => {
  const list = [item('a'), item('b'), item('c')];
  const shown = applyAnswered(list, { a: '+919845012345', b: null });
  assert.equal(shown[0]?.hasResponded, true);
  assert.equal(shown[0]?.buyerPhone, '+919845012345');
  assert.equal(shown[1]?.hasResponded, true);
  assert.equal(shown[1]?.buyerPhone, null);
  assert.equal(shown[2]?.hasResponded, false);
  assert.equal(list[0]?.hasResponded, false);
  assert.deepEqual(applyAnswered(list, {}), list);
});

test('no match says the filters, and offers to drop them one at a time', () => {
  const filters = { intent: 'rent', city: 'Hubli', propertyType: 'villa' } as const;
  assert.equal(noMatchWords(filters), 'No one is asking for this: villa to rent in Hubli. Try fewer filters.');
  assert.deepEqual(
    looserFilters(filters).map(({ next }) => next),
    [{ ...filters, propertyType: '' }, { ...filters, intent: '' }, { ...filters, city: '' }],
  );
  assert.deepEqual(looserFilters({ intent: 'rent', city: '', propertyType: '' }), []);
});

test('the filters are read from the route, leaving out what the board does not offer', () => {
  const filters = { city: 'Hubballi', intent: 'rent', propertyType: 'apartment' };
  assert.deepEqual(boardFilters(filters), filters);
  assert.deepEqual(boardFilters({ city: ['a', 'b'], intent: 'lease', propertyType: 'castle' }), NO_BOARD_FILTERS);
  assert.deepEqual(boardFilters({}), NO_BOARD_FILTERS);
});
