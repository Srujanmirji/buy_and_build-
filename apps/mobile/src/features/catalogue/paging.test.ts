import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sku } from '@buybuild/contracts/types';
import { PAGE_SIZE, nextOffset, shelfQuery, shelfRows } from './paging.ts';

const row = (id: string, offerId = `${id}-offer`): Sku => ({ id, offerId, skuCode: id }) as Sku;

test('a shelf request is always a page, never the whole catalogue', () => {
  // The failure this guards: 60,434 rows, about 106 MB, on opening a tab.
  assert.equal(
    shelfQuery({ pincode: null, q: '', category: null }, 0),
    `limit=${PAGE_SIZE}&offset=0`,
  );
});

test('the pincode, the words and the category travel with the page', () => {
  assert.equal(
    shelfQuery({ pincode: '580020', q: ' opc & ppc ', category: 'cement' }, 24),
    `limit=${PAGE_SIZE}&offset=24&pincode=580020&q=opc%20%26%20ppc&category=cement`,
  );
});

test('the next page starts after the products asked for, and stops at the total', () => {
  assert.equal(nextOffset({ rows: [row('a')], total: 30 }, 0), PAGE_SIZE);
  assert.equal(nextOffset({ rows: [row('a')], total: 30 }, 24), undefined);
  assert.equal(nextOffset({ rows: [row('a')], total: PAGE_SIZE }, 0), undefined);
});

test('an empty page ends the list even if the total says otherwise', () => {
  assert.equal(nextOffset({ rows: [], total: 500 }, 24), undefined);
});

test('a product a later page repeats is not listed, or its sellers counted, twice', () => {
  const rows = shelfRows([
    { rows: [row('a', 'a1'), row('a', 'a2'), row('b')], total: 4 },
    { rows: [row('b'), row('c')], total: 4 },
  ]);
  assert.deepEqual(
    rows.map((each) => each.offerId),
    ['a1', 'a2', 'b-offer', 'c-offer'],
  );
});
