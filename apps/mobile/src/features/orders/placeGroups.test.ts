import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlaceOrderRequest } from '@buybuild/contracts/types';
import { keyForAttempt } from './idempotency.ts';
import { placeEachSeller, placeFailureMessage, type SellerRequest } from './placeGroups.ts';

const DELIVERY = {
  deliveryName: 'Asha',
  deliveryPhone: '9800000001',
  deliveryPincode: '580020',
  deliveryAddress: '3rd Cross, Vidyanagar, Dharwad',
  deliverySlot: 'Tomorrow, 8 AM – 12 PM',
};
const asian: SellerRequest = {
  sellerKey: 'seller-a',
  sellerName: 'Asian Depot',
  request: { ...DELIVERY, items: [{ offerId: 'offer-steel', quantity: 2 }] },
};
const hubballi: SellerRequest = {
  sellerKey: 'seller-b',
  sellerName: 'Hubballi Traders',
  request: { ...DELIVERY, items: [{ offerId: 'offer-paint', quantity: 1 }] },
};

test('one order per seller, each with only its own items, in order', async () => {
  const sent: PlaceOrderRequest[] = [];
  const placedSellers: string[] = [];

  const result = await placeEachSeller(
    [asian, hubballi],
    async ({ request }) => {
      sent.push(request);
      return { orderCode: `BNB-${sent.length}` };
    },
    (seller) => placedSellers.push(seller.sellerName),
  );

  assert.deepEqual(
    sent.map((request) => request.items),
    [asian.request.items, hubballi.request.items],
  );
  assert.deepEqual(result, {
    placed: [
      { orderCode: 'BNB-1', sellerName: 'Asian Depot' },
      { orderCode: 'BNB-2', sellerName: 'Hubballi Traders' },
    ],
    failed: null,
  });
  assert.deepEqual(placedSellers, ['Asian Depot', 'Hubballi Traders']);
});

test('a failure stops at that seller: earlier orders stand, later ones are not tried', async () => {
  const refusal = new Error('Hubballi Traders doesn’t deliver to 580020.');
  const third: SellerRequest = {
    sellerKey: 'seller-c',
    sellerName: 'Third',
    request: { ...DELIVERY, items: [{ offerId: 'offer-x', quantity: 1 }] },
  };
  let calls = 0;
  const placedSellers: string[] = [];

  const result = await placeEachSeller(
    [asian, hubballi, third],
    async () => {
      calls += 1;
      if (calls === 2) throw refusal;
      return { orderCode: `BNB-${calls}` };
    },
    (seller) => placedSellers.push(seller.sellerName),
  );

  assert.equal(calls, 2);
  assert.deepEqual(result.placed, [{ orderCode: 'BNB-1', sellerName: 'Asian Depot' }]);
  assert.equal(result.failed?.seller, hubballi);
  assert.equal(result.failed?.error, refusal);
  assert.deepEqual(placedSellers, ['Asian Depot'], 'only a placed seller’s items leave the cart');
});

test('the message after a partial failure names what was placed and what was not', () => {
  assert.equal(
    placeFailureMessage({
      placed: [{ orderCode: 'BNB-2026-000001', sellerName: 'Asian Depot' }],
      totalOrders: 2,
      failedSeller: 'Hubballi Traders',
      reason: 'Hubballi Traders doesn’t deliver to 580020.',
    }),
    '1 of 2 orders placed (BNB-2026-000001). The order from Hubballi Traders couldn’t be placed: Hubballi Traders doesn’t deliver to 580020. Those items are still in your cart.',
  );
});

test('when nothing was placed, the message is just the reason', () => {
  assert.equal(
    placeFailureMessage({
      placed: [],
      totalOrders: 2,
      failedSeller: 'Asian Depot',
      reason: 'Enter a 6-digit pincode.',
    }),
    'Enter a 6-digit pincode.',
  );
});

test('two sellers get different keys, and an unchanged retry gets the same one', () => {
  const known = new Map<string, string>();
  let made = 0;
  const make = () => `key-${(made += 1)}`;

  const first = keyForAttempt(known, JSON.stringify(asian.request), make);
  const second = keyForAttempt(known, JSON.stringify(hubballi.request), make);
  const retry = keyForAttempt(known, JSON.stringify(hubballi.request), make);

  assert.notEqual(first, second);
  assert.equal(retry, second);
});

test('a placed order’s key is forgotten, so the same items ordered again are a new order', () => {
  const known = new Map<string, string>();
  let made = 0;
  const make = () => `key-${(made += 1)}`;
  const payload = JSON.stringify(asian.request);

  const placed = keyForAttempt(known, payload, make);
  known.delete(payload);
  const again = keyForAttempt(known, payload, make);

  assert.notEqual(again, placed, 'reusing it would get the old order back, silently');
});
