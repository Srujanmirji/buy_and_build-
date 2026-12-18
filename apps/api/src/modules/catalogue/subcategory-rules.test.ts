import assert from 'node:assert/strict';
import test from 'node:test';

import { ruleSubcategories, suggestSubcategory } from './subcategory-rules.js';

const suggest = (category: string, name: string, specification = '') =>
  suggestSubcategory({ category, name, specification });

test('a product is matched within its own category, the narrower rule first', () => {
  assert.deepEqual(suggest('electrical', 'Polycab 1.5 sq mm FR Wire'), { category: 'electrical', subcategory: 'wires_cables', matched: 'sq mm' });
  assert.equal(suggest('electrical', 'Finolex FR', '1.0sqmm')?.subcategory, 'wires_cables');
  assert.equal(suggest('electrical', 'Legrand 32A MCB')?.subcategory, 'circuit_breakers_dbs');
  assert.equal(suggest('cement', 'Ambuja PPC Cement 50kg')?.subcategory, 'ppc');
  assert.equal(suggest('tools', 'Bosch Hammer Drill 850W')?.subcategory, 'power_tools');
  assert.equal(suggest('tools', 'Stanley Claw Hammer')?.subcategory, 'hand_tools');
});

test('plurals count, and a size alone is a last resort', () => {
  assert.equal(suggest('steel', 'JSW Colour Coated Roofing Sheets 0.45mm')?.subcategory, 'structural_steel');
  assert.equal(suggest('steel', 'Panther 12mm')?.subcategory, 'tmt_bars');
  assert.equal(suggest('plywood', 'Particle Board 18mm')?.subcategory, 'boards');
  assert.equal(suggest('plywood', 'Club MR 16mm')?.subcategory, 'plywood_sheets');
});

test('kitchen & bath and hardware products may move to the category GoBuildMart files them under', () => {
  assert.deepEqual(suggest('kitchen_bath', 'Carysil Kitchen Sink 24x18'), {
    category: 'modular_kitchen',
    subcategory: 'kitchen_sinks_taps',
    matched: 'Kitchen',
  });
  assert.equal(suggest('kitchen_bath', 'Jaquar Overhead Shower')?.category, 'plumbing');
  assert.equal(suggest('kitchen_bath', 'AGL Galaxy Beige 800x800mm')?.category, 'tiles');
  assert.deepEqual(suggest('hardware', 'Godrej Door Lock')?.category, 'doors_windows');
  assert.deepEqual(suggest('hardware', 'Bosch Angle Grinder')?.category, 'tools');
});

test('nothing is guessed when no rule fits, nor for categories without sub-categories', () => {
  assert.equal(suggest('cement', 'ACC Suraksha Power Cement'), null);
  assert.equal(suggest('fans_appliances', 'Crompton Ceiling Fan'), null);
});

test('every sub-category a rule names belongs to the category it is suggested in', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../../../db/migrations/0101_category_taxonomy.sql', import.meta.url), 'utf8');
  for (const { category, subcategory } of ruleSubcategories()) {
    assert.ok(sql.includes(`('${subcategory}', '${category}',`), `${subcategory} in ${category}`);
  }
});
