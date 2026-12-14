import assert from 'node:assert/strict';
import test from 'node:test';

import { priceRange, withGst } from './price-range.js';

const rupees = (value: number) => value * 100;

test('several sellers: lowest to highest, rounded outwards', () => {
  assert.deepEqual(priceRange([rupees(365), rupees(405), rupees(390)]), {
    lowPaise: rupees(360),
    highPaise: rupees(410),
  });
});

test('one seller: a band around the price, never the price itself', () => {
  // ₹380 ± 5% is ₹361 – ₹399, rounded to ₹10.
  assert.deepEqual(priceRange([rupees(380)]), { lowPaise: rupees(360), highPaise: rupees(400) });
});

test('several sellers at the same price are treated like one', () => {
  assert.deepEqual(priceRange([rupees(380), rupees(380)]), priceRange([rupees(380)]));
});

test('the rounding step grows with the price', () => {
  assert.deepEqual(priceRange([rupees(54)]), { lowPaise: rupees(51), highPaise: rupees(57) });
  assert.deepEqual(priceRange([rupees(2450)]), { lowPaise: rupees(2300), highPaise: rupees(2600) });
  assert.deepEqual(priceRange([rupees(46200)]), { lowPaise: rupees(43000), highPaise: rupees(49000) });
});

test('a tiny price still has a range that is not zero', () => {
  const range = priceRange([rupees(2)]);
  assert.ok(range);
  assert.ok(range.lowPaise >= rupees(1));
  assert.ok(range.highPaise > range.lowPaise);
});

test('nothing to go on is no range', () => {
  assert.equal(priceRange([]), null);
  assert.equal(priceRange([0]), null);
});

test('GST is added the way an order line bills it, rounded to the paisa', () => {
  assert.equal(withGst(36500, 1800), 43070);
  assert.equal(withGst(38000, 2800), 48640);
  assert.equal(withGst(333, 1800), 393);
});
