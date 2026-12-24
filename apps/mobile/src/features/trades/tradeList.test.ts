import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TRADES, findTrade } from './tradeList.ts';

/** The category rows the API's migrations insert: (slug, name, group, active). */
const serverCategories = new Set(
  ['0047_hesitant_kid_colt', '0055_sheet1_service_categories'].flatMap((name) => {
    const sql = readFileSync(new URL(`../../../../api/db/migrations/${name}.sql`, import.meta.url), 'utf8');
    return [...sql.matchAll(/\('(\w+)',\s*'[^']*',\s*'[^']*',\s*true\)/g)].map((match) => match[1]);
  }),
);

test('the list is the twelve trades page 2 draws on Services', () => {
  assert.deepEqual(TRADES.map((trade) => trade.label).sort(), [
    'AC repair',
    'Architects',
    'Carpenters',
    'Contractors',
    'Electricians',
    'Interior designers',
    'Masons',
    'Movers',
    'Painters',
    'Plumbers',
    'Tile layers',
    'Welders',
  ]);
});

test('the four the listing form draws come first', () => {
  assert.deepEqual(TRADES.slice(0, 4).map((trade) => trade.one), ['Architect', 'Plumber', 'Electrician', 'Contractor']);
});

test('every code is a category the server seeds, listed once', () => {
  for (const { code } of TRADES) assert.ok(serverCategories.has(code), code);
  assert.equal(new Set(TRADES.map((trade) => trade.code)).size, TRADES.length);
});

test('an older name for a trade is the same trade, and one not drawn is not invented', () => {
  assert.equal(findTrade('civil_contractors')?.code, 'contractors');
  assert.equal(findTrade('solar'), undefined);
});
