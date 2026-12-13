import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sku } from '@buybuild/contracts/types';
import { addToCart, PLATFORM_SELLER_NAME, priceCart, removeFromCart, sellerLabel, setQuantity } from './cart.ts';

const sku = (over: Partial<Sku> = {}): Sku => ({
  id: 'sku-cement',
  offerId: 'offer-cement',
  sellerId: null,
  sellerName: null,
  skuCode: 'CEM-001',
  name: 'OPC 53 Grade Cement',
  category: 'cement',
  categoryName: 'Cement & binders',
  brand: 'ultratech',
  brandName: 'UltraTech',
  specification: '50 kg bag',
  pricePaise: 38_000,
  unit: 'bag',
  gstRateBp: 2800,
  inStock: true,
  minOrderQty: 10,
  isQrVerified: true,
  ratingCount: 0,
  ...over,
});

test('adding starts at the minimum the server will accept', () => {
  assert.deepEqual(addToCart([], sku()), [{ offerId: 'offer-cement', quantity: 10 }]);
});

test('a minimum of zero still puts one in the cart', () => {
  assert.deepEqual(addToCart([], sku({ minOrderQty: 0 })), [{ offerId: 'offer-cement', quantity: 1 }]);
});

test('adding the same thing twice raises the quantity, not the line count', () => {
  const once = addToCart([], sku());
  assert.deepEqual(addToCart(once, sku()), [{ offerId: 'offer-cement', quantity: 11 }]);
});

test('the cart is never mutated', () => {
  const before = addToCart([], sku());
  addToCart(before, sku());
  assert.deepEqual(before, [{ offerId: 'offer-cement', quantity: 10 }]);
});

test('below the minimum the line goes, rather than sticking at an unorderable number', () => {
  const lines = addToCart([], sku());
  assert.deepEqual(setQuantity(lines, 'offer-cement', 9, 10), []);
  assert.deepEqual(setQuantity(lines, 'offer-cement', 10, 10), [
    { offerId: 'offer-cement', quantity: 10 },
  ]);
});

test('removing takes only what was asked for', () => {
  const lines = [
    { offerId: 'offer-cement', quantity: 10 },
    { offerId: 'offer-steel', quantity: 4 },
  ];
  assert.deepEqual(removeFromCart(lines, 'offer-cement'), [{ offerId: 'offer-steel', quantity: 4 }]);
});

test('GST is rounded per line, because the rate differs per line', () => {
  const cement = sku();
  const steel = sku({ id: 'sku-steel', offerId: 'offer-steel', pricePaise: 5_400, gstRateBp: 1800, minOrderQty: 1 });

  const totals = priceCart(
    [
      { offerId: 'offer-cement', quantity: 10 },
      { offerId: 'offer-steel', quantity: 3 },
    ],
    [cement, steel],
  );

  // 380000 at 28% is 106400; 16200 at 18% is 2916.
  assert.equal(totals.subtotalPaise, 396_200);
  assert.equal(totals.gstPaise, 109_316);
  assert.equal(totals.totalPaise, 505_516);
});

test('a half paise rounds the way the server rounds it', () => {
  // 725 at 18% is 130.5 paise, which Math.round takes to 131.
  const odd = sku({ id: 'sku-odd', offerId: 'offer-odd', pricePaise: 725, gstRateBp: 1800, minOrderQty: 1 });
  const totals = priceCart([{ offerId: 'offer-odd', quantity: 1 }], [odd]);

  assert.equal(totals.gstPaise, 131);
});

test('an offer that has gone is dropped, not priced at nothing', () => {
  const totals = priceCart([{ offerId: 'offer-gone', quantity: 5 }], [sku()]);

  assert.deepEqual(totals.lines, []);
  assert.equal(totals.totalPaise, 0);
});

const cement = sku();
const steel = sku({ id: 'sku-steel', offerId: 'offer-steel', sellerId: 'seller-a', sellerName: 'Asian Depot', pricePaise: 7_000, gstRateBp: 1800, minOrderQty: 1 });
const paint = sku({ id: 'sku-paint', offerId: 'offer-paint', sellerId: 'seller-b', sellerName: 'Hubballi Traders', pricePaise: 50_000, gstRateBp: 1800, minOrderQty: 1 });
const rebar = sku({ id: 'sku-rebar', offerId: 'offer-rebar', sellerId: 'seller-a', sellerName: 'Asian Depot', pricePaise: 9_000, gstRateBp: 1800, minOrderQty: 1 });

test('the basket is grouped by seller, in the order each seller was first added', () => {
  const totals = priceCart(
    [
      { offerId: 'offer-steel', quantity: 2 },
      { offerId: 'offer-cement', quantity: 10 },
      { offerId: 'offer-rebar', quantity: 1 },
      { offerId: 'offer-paint', quantity: 1 },
    ],
    [cement, steel, paint, rebar],
  );

  assert.deepEqual(
    totals.groups.map((group) => [group.sellerKey, group.sellerName, group.lines.map((line) => line.sku.offerId)]),
    [
      ['seller-a', 'Asian Depot', ['offer-steel', 'offer-rebar']],
      ['platform', PLATFORM_SELLER_NAME, ['offer-cement']],
      ['seller-b', 'Hubballi Traders', ['offer-paint']],
    ],
  );
});

test('each seller group is priced like a basket of its own, and the groups add up to the basket', () => {
  const totals = priceCart(
    [
      { offerId: 'offer-steel', quantity: 2 },
      { offerId: 'offer-rebar', quantity: 1 },
      { offerId: 'offer-cement', quantity: 10 },
    ],
    [cement, steel, rebar],
  );
  const [asian, platform] = totals.groups;

  assert.equal(asian?.subtotalPaise, 23_000);
  assert.equal(asian?.gstPaise, 2_520 + 1_620);
  assert.equal(asian?.totalPaise, 23_000 + 4_140);
  assert.equal(platform?.totalPaise, 380_000 + 106_400);
  const sum = (key: 'subtotalPaise' | 'gstPaise' | 'totalPaise') => totals.groups.reduce((total, group) => total + group[key], 0);
  assert.equal(sum('subtotalPaise'), totals.subtotalPaise);
  assert.equal(sum('gstPaise'), totals.gstPaise);
  assert.equal(sum('totalPaise'), totals.totalPaise);
});

test('platform stock is one group whether the seller is null or missing', () => {
  const missing = sku({ id: 'sku-sand', offerId: 'offer-sand', minOrderQty: 1 });
  delete (missing as Partial<Sku>).sellerId;
  delete (missing as Partial<Sku>).sellerName;

  const totals = priceCart([{ offerId: 'offer-cement', quantity: 10 }, { offerId: 'offer-sand', quantity: 1 }], [cement, missing]);

  assert.equal(totals.groups.length, 1);
  assert.equal(totals.groups[0]?.sellerName, 'Buy N Build');
  assert.equal(totals.groups[0]?.lines.length, 2);
});

test('a line whose offer has gone joins no group', () => {
  const totals = priceCart([{ offerId: 'offer-gone', quantity: 1 }, { offerId: 'offer-steel', quantity: 1 }], [steel]);
  assert.deepEqual(totals.groups.map((group) => group.sellerKey), ['seller-a']);
});

test('an empty basket has no groups', () => {
  assert.deepEqual(priceCart([], [cement]).groups, []);
});

test('a seller with no name reads as the platform, the same everywhere', () => {
  assert.equal(sellerLabel(null), 'Buy N Build');
  assert.equal(sellerLabel(undefined), 'Buy N Build');
  assert.equal(sellerLabel('Asian Depot'), 'Asian Depot');
});
