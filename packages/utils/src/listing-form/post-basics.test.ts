import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, type OwnerListingDraft } from './post-property.ts';
import { categoryPatch, hasLaterAnswers, purposePatch, rolePatch, typePatch } from './post-basics.ts';

const BASICS: OwnerListingDraft = { ...EMPTY_DRAFT, role: 'owner', purpose: 'rent', category: 'residential', propertyType: 'apartment' };

test('a PG is rented, and selling one starts the kind again', () => {
  const pg = { ...BASICS, ...categoryPatch(BASICS, 'pg') };
  assert.equal(pg.purpose, 'rent');
  assert.equal(pg.propertyType, 'pg');
  assert.deepEqual(purposePatch(pg, 'sale'), { purpose: 'sale', category: 'residential', propertyType: '', occupancy: '' });
  assert.deepEqual(purposePatch(BASICS, 'rent'), { purpose: 'rent', transactionType: '' });
});

test('a new group clears the kind, and a plot is measured in sq yd', () => {
  const plot = categoryPatch(BASICS, 'plot');
  assert.equal(plot.propertyType, '');
  assert.equal(plot.areaUnit, 'sqyd');
});

test('only an agent keeps a mandate, and a new kind clears its follow-ups', () => {
  assert.deepEqual(rolePatch('owner'), { role: 'owner', agentMandate: '' });
  assert.deepEqual(rolePatch('agent'), { role: 'agent' });
  assert.deepEqual(typePatch('villa'), { propertyType: 'villa', propertySubtype: '', locatedIn: '' });
});

test('later answers are those a reshaping change would lose', () => {
  assert.equal(hasLaterAnswers(BASICS), false);
  assert.equal(hasLaterAnswers({ ...BASICS, price: '25000' }), true);
  assert.equal(hasLaterAnswers({ ...BASICS, title: '   ' }), false);
});
