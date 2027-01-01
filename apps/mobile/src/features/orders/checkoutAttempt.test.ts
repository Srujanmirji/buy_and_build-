import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkHeld,
  HeldCartChangedError,
  heldFirst,
  isOrderingClosed,
  isUnanswered,
  pendingAfterFailure,
  ReplayedCancelledError,
  sameItems,
  type HeldAttempt,
} from './checkoutAttempt.ts';

/** The app's ApiError, by shape: pure modules can't load the API client. */
const apiError = (status: number, code?: string) =>
  Object.assign(new Error('x'), { name: 'ApiError', status, code });

const held: HeldAttempt = {
  key: 'key-a',
  userId: 'buyer-1',
  sellerName: 'Hubballi Traders',
  label: 'UltraTech Cement × 5',
  items: [{ offerId: 'offer-cement', quantity: 5 }],
};

test('a dropped connection, a server error or an unreadable reply is unanswered', () => {
  assert.equal(isUnanswered(new TypeError('Network request failed')), true);
  assert.equal(isUnanswered(apiError(502)), true);
  assert.equal(isUnanswered(apiError(500)), true);
  // parsedWith answers an unreadable 2xx with status 0.
  assert.equal(isUnanswered(apiError(0)), true);
});

test('a refusal is an answer', () => {
  for (const status of [400, 401, 409, 429])
    assert.equal(isUnanswered(apiError(status)), false, String(status));
  assert.equal(isUnanswered(new Error('something')), false);
});

test('ordering closed is an answer, though it is a 503: a new key goes, a held one stays', () => {
  const closed = apiError(503, 'ORDERING_CLOSED');
  assert.equal(isOrderingClosed(closed), true);
  assert.equal(isUnanswered(closed), false);
  assert.equal(isOrderingClosed(apiError(503)), false);
  assert.equal(isUnanswered(apiError(503, 'SERVICE_UNAVAILABLE')), true);

  const pending = { 'seller-a': held };
  assert.deepEqual(pendingAfterFailure(pending, 'seller-a', 'seller-a', closed), {});
  // From an earlier try nobody answered: that one may be placed.
  assert.deepEqual(pendingAfterFailure(pending, 'seller-a', null, closed), pending);
});

test('a held seller is sent first, and the rest keep their order', () => {
  const sellers = ['seller-c', 'seller-b', 'seller-a'].map((sellerKey) => ({ sellerKey }));
  assert.deepEqual(
    heldFirst(sellers, { 'seller-a': held }).map((seller) => seller.sellerKey),
    ['seller-a', 'seller-c', 'seller-b'],
  );
});

test('only a key made in that press is released, and only on a refusal', () => {
  const pending = { 'seller-a': held, 'seller-b': { ...held, key: 'key-b' } };

  assert.deepEqual(
    Object.keys(pendingAfterFailure(pending, 'seller-a', 'seller-a', apiError(409))),
    ['seller-b'],
  );
  // Unanswered: the order may exist, so the key stays.
  assert.deepEqual(
    Object.keys(pendingAfterFailure(pending, 'seller-a', 'seller-a', new TypeError('x'))),
    ['seller-a', 'seller-b'],
  );
  // A held key, refused on a retry (a rate limit, an expired session), says
  // nothing about whether the first try placed it: it stays.
  assert.deepEqual(Object.keys(pendingAfterFailure(pending, 'seller-a', null, apiError(429))), [
    'seller-a',
    'seller-b',
  ]);
});

test('a replayed order since cancelled spends its key, whoever made it', () => {
  const pending = { 'seller-a': held };
  assert.deepEqual(
    pendingAfterFailure(pending, 'seller-a', null, new ReplayedCancelledError('x')),
    {},
  );
});

test('items compare as a set of offers and quantities', () => {
  assert.equal(
    sameItems(
      [
        { offerId: 'a', quantity: 1 },
        { offerId: 'b', quantity: 2 },
      ],
      [
        { offerId: 'b', quantity: 2 },
        { offerId: 'a', quantity: 1 },
      ],
    ),
    true,
  );
  assert.equal(sameItems([{ offerId: 'a', quantity: 1 }], [{ offerId: 'a', quantity: 2 }]), false);
});

test('a held seller unchanged in the cart passes, even if its item is no longer orderable', () => {
  const cart = [{ offerId: 'offer-cement', quantity: 5 }];
  // Unavailable: no orderable lines for this seller, but the cart still holds it.
  assert.doesNotThrow(() => checkHeld(held, [], cart));
  assert.doesNotThrow(() => checkHeld(held, ['offer-cement'], cart));
});

test('a held seller whose cart changed sends nothing, and says what to put back', () => {
  assert.throws(
    () => checkHeld(held, ['offer-cement'], [{ offerId: 'offer-cement', quantity: 20 }]),
    (error: unknown) =>
      error instanceof HeldCartChangedError &&
      /Your cart for Hubballi Traders changed.*UltraTech Cement × 5/.test(error.message),
  );
  // Another item added from the same seller is a change too.
  assert.throws(
    () =>
      checkHeld(
        held,
        ['offer-cement', 'offer-steel'],
        [
          { offerId: 'offer-cement', quantity: 5 },
          { offerId: 'offer-steel', quantity: 1 },
        ],
      ),
    HeldCartChangedError,
  );
});

test('a held seller whose items left the cart sends nothing, and says so', () => {
  assert.throws(
    () => checkHeld(held, [], []),
    (error: unknown) =>
      error instanceof HeldCartChangedError &&
      /Hubballi Traders.*no longer in your cart.*UltraTech Cement × 5/.test(error.message),
  );
});
