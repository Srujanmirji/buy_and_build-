import assert from 'node:assert/strict';
import test from 'node:test';

import { sellerPartOfRefund } from './refund-split.js';

/** ₹1,000 paid, of which the seller's share is ₹899.99: rounding has somewhere to go. */
const SHARE = 89_999n;
const GROSS = 100_000n;

test("the seller's part is pro rata, rounded down: the seller's way", () => {
  // floor(89,999 × 33,333 / 100,000) = floor(29,999.37…), as the ledger test has it.
  assert.equal(sellerPartOfRefund(SHARE, GROSS, 33_333n), 29_999n);
});

test('a full refund takes the whole share, and nothing refunded takes nothing', () => {
  assert.equal(sellerPartOfRefund(SHARE, GROSS, GROSS), SHARE);
  assert.equal(sellerPartOfRefund(SHARE, GROSS, 0n), 0n);
  assert.equal(sellerPartOfRefund(0n, 0n, 0n), 0n);
});

test('a refund too small to move a paisa of the share takes nothing', () => {
  assert.equal(sellerPartOfRefund(SHARE, GROSS, 1n), 0n);
});

test('refunds taken one by one add up to the same as one refund of their total', () => {
  const steps = [1n, 33_332n, 7n, 25_000n, 41_660n];
  let refunded = 0n;
  let taken = 0n;
  for (const step of steps) {
    taken +=
      sellerPartOfRefund(SHARE, GROSS, refunded + step) -
      sellerPartOfRefund(SHARE, GROSS, refunded);
    refunded += step;
  }
  assert.equal(refunded, GROSS);
  assert.equal(taken, sellerPartOfRefund(SHARE, GROSS, refunded));
});
