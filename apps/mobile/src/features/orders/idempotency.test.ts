import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zPlaceOrderHeaders } from '@buybuild/contracts/schemas';
import { checkoutDefaults, keyForAttempt, newIdempotencyKey } from './idempotency.ts';

test('every key is one the server accepts, and no two are the same', () => {
  const keys = Array.from({ length: 1000 }, () => newIdempotencyKey());
  // The contract's rule, which the server enforces in orders.routes.ts.
  for (const key of keys) {
    assert.ok(zPlaceOrderHeaders.safeParse({ 'Idempotency-Key': key }).success, key);
  }
  assert.equal(new Set(keys).size, keys.length);
});

test('retrying the same order reuses its key', () => {
  // The point of the key: a dropped connection after the order was placed,
  // then a second tap, must get the first order back rather than a second.
  const known = new Map<string, string>();
  const first = keyForAttempt(known, '{"items":[1]}');
  assert.equal(keyForAttempt(known, '{"items":[1]}'), first);
});

test('a different order gets a different key', () => {
  // The server returns the stored order for a key it has seen, whatever is
  // sent with it: a changed basket or address must not get the old order back.
  const known = new Map<string, string>();
  const first = keyForAttempt(known, '{"items":[1],"address":"A"}');
  assert.notEqual(keyForAttempt(known, '{"items":[1],"address":"B"}'), first);
  assert.notEqual(keyForAttempt(known, '{"items":[2],"address":"A"}'), first);
});

test('checkout reopened after a failed attempt starts from that attempt', () => {
  // Leaving checkout empties its form. Retyped from memory, the address comes
  // back a comma different, gets a new key, and a second order is placed if
  // the first one went through. So the form comes back as it was sent.
  const last = {
    items: [{ offerId: 'offer-1', quantity: 5 }],
    deliveryName: 'Asha Rao',
    deliveryPhone: '9800000001',
    deliveryPincode: '580020',
    deliveryAddress: 'Flat 4, 2nd Cross, Vidyanagar',
    deliverySlot: 'Tomorrow, 8 AM – 12 PM',
  };
  assert.deepEqual(
    checkoutDefaults(last, { fullName: 'Someone Else', phone: '+919811111111' }, 'First slot'),
    {
      fullName: 'Asha Rao',
      phone: '9800000001',
      pincode: '580020',
      address: 'Flat 4, 2nd Cross, Vidyanagar',
      slot: 'Tomorrow, 8 AM – 12 PM',
    },
  );
});

test('a first visit to checkout starts from the account', () => {
  assert.deepEqual(
    checkoutDefaults(null, { fullName: 'Asha Rao', phone: '+919800000001' }, 'First slot'),
    {
      fullName: 'Asha Rao',
      phone: '9800000001',
      pincode: '',
      address: '',
      slot: 'First slot',
    },
  );
  assert.deepEqual(checkoutDefaults(null, null, 'First slot'), {
    fullName: '',
    phone: '',
    pincode: '',
    address: '',
    slot: 'First slot',
  });
});
