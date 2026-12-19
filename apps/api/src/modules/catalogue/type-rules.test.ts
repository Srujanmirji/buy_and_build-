import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { suggestType, TYPES } from './type-rules.js';

const suggest = (subcategory: string, name: string, specification = '') =>
  suggestType({ category: 'any', name, specification }, subcategory)?.subcategory ?? null;

test('a product is matched within its own sub-category, the narrower type first', () => {
  assert.equal(suggest('wires_cables', 'Orbit Armoured Copper Cable'), 'armored_cables');
  assert.equal(suggest('wires_cables', 'Polycab 1.5 sq mm FR Wire'), 'copper_wires');
  assert.equal(suggest('tmt_bars', 'JSW Neosteel TMT Fe 550D 12mm'), 'fe_550_grade');
  assert.equal(suggest('ready_mix_concrete', 'RDC M20', 'M20'), 'standard_mix_concrete');
  assert.equal(suggest('pipes_fittings', 'CPVC Elbow 1 inch'), 'elbows');
  assert.equal(suggest('plywood_sheets', 'Marine Ply BWP 18mm'), 'marine_plywood');
});

test('only where GoBuildMart has one shelf for the rest is a vague name placed', () => {
  assert.equal(suggest('ppc', 'ACC Suraksha Power Cement'), 'ppc_cement');
  assert.equal(suggest('interior_paints', 'Silk Glamor'), 'emulsion_paints');
  assert.equal(suggest('tmt_bars', 'Panther 12mm'), null);
  assert.equal(suggest('structural_steel', 'ISMB 200'), null);
  assert.equal(suggest('gypsum_pop', 'Gypsum Plaster'), null);
});

test('the rules and migration 0106 list the same types, each in the same sub-category', () => {
  const sql = readFileSync(new URL('../../../db/migrations/0106_product_type_list.sql', import.meta.url), 'utf8');
  const stored = [...sql.matchAll(/^ {2}\('([a-z0-9_]+)', '[a-z_]+', '([a-z_]+)', '/gm)].map((row) => `${row[2]}/${row[1]}`);
  const ruled = Object.entries(TYPES).flatMap(([parent, types]) => types.map(([slug]) => `${parent}/${slug}`));
  assert.deepEqual(stored.sort(), ruled.sort());
});
