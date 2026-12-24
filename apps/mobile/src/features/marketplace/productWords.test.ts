import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sku } from '@buybuild/contracts/types';
import { groupByProduct, mergeOptions } from '../catalogue/grouping.ts';
import { cardPrice, heroCard, manyOf, oneOf, packOf, priceWords, sellersNote, shopRows } from './productWords.ts';

const sku = (over: Partial<Sku>): Sku =>
  ({
    id: 'a', offerId: 'o', sellerId: 's', skuCode: 'a', name: 'ACC Gold', category: 'cement', specification: '50 kg bag',
    unit: 'bag', pricePaise: 40_000, inStock: true, priceRange: { lowPaise: 43_000, highPaise: 48_000 }, ...over,
  }) as Sku;
const cards = (...rows: Sku[]) => mergeOptions(groupByProduct(rows));
const only = (row: Sku) => {
  const [card] = cards(row);
  assert.ok(card);
  return card;
};

test('units read as words where they are words', () => {
  assert.equal(manyOf('bag'), 'bags');
  assert.equal(manyOf('box'), 'boxes');
  assert.equal(manyOf('kg'), 'kg');
  assert.equal(oneOf('bag'), 'a bag');
});

test('a pack is named only when the specification is one', () => {
  assert.equal(packOf('bag', '50 kg bag'), '50 kg bag');
  assert.equal(packOf('bag', '53 grade'), null);
  assert.equal(packOf('kg', undefined), null);
});

test('a price says what it is for, and a missing one is not invented', () => {
  assert.deepEqual(cardPrice(only(sku({}))), { price: '₹430 – ₹480', caption: 'per 50 kg bag, incl. GST' });
  assert.deepEqual(priceWords(null, 'bag'), { price: 'Price on request' });
});

test('one size’s pack does not speak for every size', () => {
  const card = { ...only(sku({})), moreOptions: 2 };
  assert.equal(cardPrice(card).caption, 'per bag, incl. GST');
});

test('sellers are counted only when they are sellers', () => {
  assert.equal(sellersNote(only(sku({})).group), '1 seller near you');
  assert.equal(sellersNote(only(sku({ inStock: false })).group), 'Out of stock near you');
  assert.equal(sellersNote(only(sku({ sellerId: null })).group), undefined);
  assert.equal(sellersNote(only(sku({ offerId: null, pricePaise: null })).group), 'No seller near you yet');
});

test('the home opens on a photographed, priced product, other than cement when there is one', () => {
  const list = cards(
    sku({}),
    sku({ id: 'b', skuCode: 'b', category: 'steel', priceRange: null }),
    sku({ id: 'c', skuCode: 'c', category: 'steel', sellerId: null }),
    sku({ id: 'd', skuCode: 'd', category: 'steel' }),
  );
  assert.equal(heroCard(list, () => true)?.group.id, 'd');
  assert.equal(heroCard(list, (card) => card.group.id !== 'd')?.group.id, 'a');
  assert.equal(heroCard(list, () => false), null);
  // Nothing priced, as without a pincode: a photo alone is enough.
  assert.equal(heroCard(list, (card) => card.group.id === 'b')?.group.id, 'b');
});

test('a shop repeats one wide, two halves and a square, losing nothing', () => {
  assert.deepEqual(shopRows([1, 2, 3, 4, 5, 6]), [
    { kind: 'wide', items: [1] },
    { kind: 'pair', items: [2, 3] },
    { kind: 'square', items: [4] },
    { kind: 'wide', items: [5] },
    { kind: 'pair', items: [6] },
  ]);
  assert.deepEqual(shopRows([]), []);
});
