import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemIcon } from './itemIcons.ts';

test('a thing in a home gets its own picture, and an unknown one a tick', () => {
  assert.equal(itemIcon('Car parking'), 'car');
  assert.equal(itemIcon('Park'), 'leaf');
  assert.equal(itemIcon('2 × Fan'), 'fan');
  assert.equal(itemIcon('Exhaust fan'), 'exhaustFan');
  assert.equal(itemIcon('Vaastu compliant'), 'check');
});
