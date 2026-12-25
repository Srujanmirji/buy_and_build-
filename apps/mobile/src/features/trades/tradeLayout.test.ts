import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRADES } from './tradeList.ts';
import {
  HOME_LINKS,
  HOME_SMALL,
  HOME_TILES,
  SEARCH_CHIPS,
  otherTrades,
  searchChips,
  shownService,
  tradeChips,
} from './tradeLayout.ts';

const codes = TRADES.map((trade) => trade.code).sort();

test('Services Home shows each of the twelve trades exactly once', () => {
  const shown = [...HOME_LINKS, ...HOME_TILES.flat().map((tile) => tile.trade), ...HOME_SMALL];
  assert.deepEqual([...shown].sort(), codes);
});

test('Search offers every trade, the four drawn ones first', () => {
  assert.deepEqual(SEARCH_CHIPS.slice(0, 4), [
    'contractors',
    'electricians',
    'plumbers',
    'architects',
  ]);
  assert.deepEqual([...SEARCH_CHIPS].sort(), codes);
});

test('a trade page always has its own chip, after All and the drawn four', () => {
  const drawn = ['all', 'architects', 'plumbers', 'electricians', 'contractors'];
  assert.deepEqual(tradeChips('electricians'), drawn);
  assert.deepEqual(tradeChips('civil_contractors'), drawn);
  assert.deepEqual(tradeChips('masonry'), [...drawn, 'masonry']);
  assert.deepEqual(tradeChips('all'), drawn);
});

test('"Pick another trade" never offers the one that came up empty', () => {
  assert.deepEqual(otherTrades('architects'), ['contractors', 'plumbers', 'electricians']);
  assert.deepEqual(otherTrades('plumbers'), ['contractors', 'electricians', 'architects']);
});

test('an interest sent in the website’s words reads as the trade, and other words are kept', () => {
  assert.equal(shownService('Hvac', 'hvac'), 'AC repair');
  assert.equal(shownService('Contractors', 'contractors'), 'Contractors');
  assert.equal(shownService('House wiring', 'electricians'), 'House wiring');
  // One of the other services, sent by its catalogue name.
  assert.equal(shownService('Wiring & Elecrtician', 'contractors'), 'Electrician');
});

test('Search shows the chosen trade’s chip even when it is not one of the twelve', () => {
  assert.deepEqual(searchChips(null), SEARCH_CHIPS);
  assert.deepEqual(searchChips('plumbers'), SEARCH_CHIPS);
  assert.deepEqual(searchChips('lock'), ['lock', ...SEARCH_CHIPS]);
});
