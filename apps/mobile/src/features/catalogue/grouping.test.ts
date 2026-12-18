import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sku } from '@buybuild/contracts/types';
import { groupByProduct, mergeOptions, nearbyFirst } from './grouping.ts';

const offer = (over: Partial<Sku> = {}): Sku =>
  ({
    id: 'sku-cement',
    offerId: 'offer-1',
    sellerId: 'seller-1',
    sellerName: 'Sri Balaji Traders',
    skuCode: 'mat-101',
    name: 'UltraTech Cement 50kg',
    category: 'cement',
    categoryName: 'Cement & binders',
    brand: 'ultratech',
    brandName: 'UltraTech',
    specification: '53 grade',
    pricePaise: 38_000,
    unit: 'bag',
    gstRateBp: 2800,
    inStock: true,
    minOrderQty: 1,
    ...over,
  }) as Sku;

test('two sellers of one product are one card, not two', () => {
  // The failure this guards: the same bag of cement twice down the shelf,
  // under one list key, the moment a second seller prices it.
  const grouped = groupByProduct([
    offer({ offerId: 'a', sellerName: 'Platform', pricePaise: 38_000 }),
    offer({ offerId: 'b', sellerName: 'Dharwad Traders', pricePaise: 36_500 }),
  ]);

  assert.equal(grouped.length, 1);
  assert.equal(grouped[0]?.sellerCount, 2);
});

test('the cheapest seller comes first, which is the point of comparing', () => {
  const grouped = groupByProduct([
    offer({ offerId: 'a', pricePaise: 38_000 }),
    offer({ offerId: 'b', pricePaise: 36_500 }),
    offer({ offerId: 'c', pricePaise: 40_000 }),
  ]);

  assert.equal(grouped[0]?.fromPricePaise, 36_500);
  assert.deepEqual(grouped[0]?.offers.map((o) => o.offerId), ['b', 'a', 'c']);
});

test('different products stay separate', () => {
  const grouped = groupByProduct([
    offer({ id: 'sku-cement', offerId: 'a' }),
    offer({ id: 'sku-steel', offerId: 'b', name: 'Jindal TMT' }),
  ]);

  assert.equal(grouped.length, 2);
});

test('no price is not a low price', () => {
  // Treating null as zero would put every product nobody sells first in a
  // cheapest-first list.
  const grouped = groupByProduct([
    offer({ offerId: null, pricePaise: null }),
    offer({ offerId: 'b', pricePaise: 36_500 }),
  ]);

  assert.equal(grouped[0]?.offers[0]?.offerId, 'b');
  assert.equal(grouped[0]?.fromPricePaise, 36_500);
});

test('a product nobody sells has no sellers, no price, and is unavailable', () => {
  const grouped = groupByProduct([offer({ offerId: null, pricePaise: null })]);

  assert.equal(grouped[0]?.sellerCount, 0);
  assert.equal(grouped[0]?.fromPricePaise, null);
  assert.equal(grouped[0]?.isUnavailable, true);
});

test('our own price with no seller attached is a price, but not a seller', () => {
  const grouped = groupByProduct([offer({ sellerId: null, sellerName: null })]);

  assert.equal(grouped[0]?.sellerCount, 0);
  assert.equal(grouped[0]?.offerCount, 1);
  assert.equal(grouped[0]?.fromPricePaise, 38_000);
  assert.equal(grouped[0]?.isUnavailable, false);
});

test('our own price beside one real seller is one seller, not two', () => {
  const grouped = groupByProduct([
    offer({ offerId: 'a', sellerId: null, sellerName: null }),
    offer({ offerId: 'b' }),
  ]);

  assert.equal(grouped[0]?.sellerCount, 1);
  assert.equal(grouped[0]?.offerCount, 2);
});

test('every seller out of stock reads as unavailable', () => {
  const grouped = groupByProduct([
    offer({ offerId: 'a', inStock: false }),
    offer({ offerId: 'b', inStock: false }),
  ]);

  assert.equal(grouped[0]?.isUnavailable, true);
});

test('one seller in stock is enough', () => {
  const grouped = groupByProduct([
    offer({ offerId: 'a', inStock: false }),
    offer({ offerId: 'b', inStock: true }),
  ]);

  assert.equal(grouped[0]?.isUnavailable, false);
});

test('products keep the order they arrived in', () => {
  // Whatever the screen sorted by still holds; this only folds duplicates.
  const grouped = groupByProduct([
    offer({ id: 'sku-steel', offerId: 'a', name: 'Jindal TMT' }),
    offer({ id: 'sku-cement', offerId: 'b' }),
    offer({ id: 'sku-steel', offerId: 'c', name: 'Jindal TMT' }),
  ]);

  assert.deepEqual(grouped.map((g) => g.id), ['sku-steel', 'sku-cement']);
});

test('the sizes of one product are one card, with +N more and the range across them', () => {
  const group = { id: 'g-tmt', name: 'JSW Neosteel TMT', optionCount: 3, priceRange: { lowPaise: 9600, highPaise: 11500 } };
  const cards = mergeOptions(
    groupByProduct([
      offer(),
      offer({ id: 'tmt-8', skuCode: 'tmt-8', name: 'JSW TMT 8mm', group }),
      offer({ id: 'tmt-12', skuCode: 'tmt-12', name: 'JSW TMT 12mm', group }),
    ]),
  );

  assert.deepEqual(
    cards.map((card) => [card.name, card.moreOptions, card.group.id]),
    [
      ['UltraTech Cement 50kg', 0, 'sku-cement'],
      ['JSW Neosteel TMT', 2, 'tmt-8'],
    ],
  );
  assert.deepEqual(cards[1]?.priceRange, { lowPaise: 9600, highPaise: 11500 });
});

test('a product with one option on sale keeps its own card', () => {
  const group = { id: 'g', name: 'Group', optionCount: 1, priceRange: null };
  const [card] = mergeOptions(groupByProduct([offer({ group })]));
  assert.equal(card?.name, 'UltraTech Cement 50kg');
  assert.equal(card?.moreOptions, 0);
});

test('products with a nearby seller come first, the rest stay, order otherwise stable', () => {
  const cards = mergeOptions(
    groupByProduct([
      offer({ id: 'none', offerId: null, sellerId: null, pricePaise: null }),
      offer({ id: 'out', offerId: 'o1', inStock: false }),
      offer({ id: 'a', offerId: 'o2' }),
      offer({ id: 'b', offerId: 'o3' }),
    ]),
  );

  assert.deepEqual(
    nearbyFirst(cards).map((c) => c.group.id),
    ['a', 'b', 'out', 'none'],
  );
  assert.equal(nearbyFirst(cards).length, cards.length);
  assert.deepEqual(
    cards.map((c) => c.group.id),
    ['none', 'out', 'a', 'b'],
  );
});
