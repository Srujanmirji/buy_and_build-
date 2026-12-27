import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRADES } from './tradeList.ts';
import {
  HOME_TRADES,
  SEARCH_CHIPS,
  otherTrades,
  searchChips,
  shownService,
  tradeChips,
} from './tradeLayout.ts';

const codes = TRADES.map((trade) => trade.code).sort();

test('Services Home shows each of the twelve trades exactly once', () => {
  assert.deepEqual([...HOME_TRADES].sort(), codes);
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

test('a trade page always has its own chip, first, before All and the drawn four', () => {
  const drawn = ['all', 'architects', 'plumbers', 'electricians', 'contractors'];
  const after = (code: string) => [code, ...drawn.filter((chip) => chip !== code)];
  assert.deepEqual(tradeChips('electricians'), after('electricians'));
  assert.deepEqual(tradeChips('civil_contractors'), after('contractors'));
  assert.deepEqual(tradeChips('masonry'), ['masonry', ...drawn]);
  assert.deepEqual(tradeChips('all'), drawn);
});

test('"Pick another trade" never offers the one that came up empty', () => {
  assert.deepEqual(otherTrades('architects'), [
    'contractors',
    'plumbers',
    'electricians',
    'carpenters',
  ]);
  assert.deepEqual(otherTrades('plumbers', 2), ['contractors', 'electricians']);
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
