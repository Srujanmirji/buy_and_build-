import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sku } from '@buybuild/contracts/types';
import {
  PAGE_SIZE,
  basketQueries,
  nextOffset,
  offersToAsk,
  shelfQuery,
  shelfRows,
} from './paging.ts';

const row = (id: string, offerId = `${id}-offer`): Sku => ({ id, offerId, skuCode: id }) as Sku;

test('a shelf request is always a page, never the whole catalogue', () => {
  // The failure this guards: 60,434 rows, about 106 MB, on opening a tab.
  // 100 is the most the server gives: a page of 24 was often all sizes of one card.
  assert.equal(shelfQuery({ pincode: null, q: '', category: null }, 0), 'limit=100&offset=0');
});

test('the pincode, the words and the category travel with the page', () => {
  assert.equal(
    shelfQuery({ pincode: '580020', q: ' opc & ppc ', category: 'cement' }, PAGE_SIZE),
    `limit=${PAGE_SIZE}&offset=${PAGE_SIZE}&pincode=580020&q=opc%20%26%20ppc&category=cement`,
  );
});

test('the next page starts after the products asked for, and stops at the total', () => {
  assert.equal(nextOffset({ rows: [row('a')], total: PAGE_SIZE + 1 }, 0), PAGE_SIZE);
  assert.equal(nextOffset({ rows: [row('a')], total: PAGE_SIZE + 1 }, PAGE_SIZE), undefined);
  assert.equal(nextOffset({ rows: [row('a')], total: PAGE_SIZE }, 0), undefined);
});

test('an empty page ends the list even if the total says otherwise', () => {
  assert.equal(nextOffset({ rows: [], total: 500 }, PAGE_SIZE), undefined);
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

test('an empty basket asks the server for nothing', () => {
  assert.deepEqual(basketQueries('580020', []), []);
});

test('a basket asks for its own offers, where the buyer is', () => {
  assert.deepEqual(basketQueries('580020', ['a', 'b']), ['offerIds=a,b&pincode=580020']);
  assert.deepEqual(basketQueries(null, ['a']), ['offerIds=a']);
});

test('a basket bigger than one request may name is asked for in several, with nothing left out', () => {
  const ids = Array.from({ length: 101 }, (_, index) => `o${index}`);
  const named = basketQueries(null, ids).map((query) => query.replace('offerIds=', '').split(','));
  assert.deepEqual(
    named.map((each) => each.length),
    [50, 50, 1],
  );
  assert.deepEqual(named.flat(), ids);
});

test('taking a line out asks for nothing new, adding one asks again, and emptying asks for nothing', () => {
  const asked = ['a', 'b'];
  // The same array back: a seller's lines leave mid-checkout, and the prices on screen must stay.
  assert.equal(offersToAsk(asked, ['b']), asked);
  assert.deepEqual(offersToAsk(asked, ['b', 'c']), ['b', 'c']);
  assert.deepEqual(offersToAsk(asked, []), []);
});
