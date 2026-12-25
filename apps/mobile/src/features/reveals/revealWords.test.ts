import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limitTitle, meterBars, receiptWords, revealsLeft, seenLine } from './revealWords.ts';

test('the meter fills one bar for each reveal left', () => {
  assert.deepEqual(meterBars(4, 5), [true, true, true, true, false]);
  assert.deepEqual(meterBars(0, 3), [false, false, false]);
});

test('no meter when the allowance is unknown or too large to draw', () => {
  assert.deepEqual(meterBars(2, null), []);
  assert.deepEqual(meterBars(0, 0), []);
  assert.deepEqual(meterBars(40, 50), []);
});

test('the words count the allowance the server gave', () => {
  assert.equal(revealsLeft(4), '4 free reveals left this month');
  assert.equal(revealsLeft(1), '1 free reveal left this month');
  assert.equal(limitTitle(5), 'You have used your 5 free reveals this month');
  assert.equal(limitTitle(1), 'You have used your free reveal this month');
});

test('after a reveal it says who can now see the person, or that nothing was used', () => {
  assert.equal(seenLine(false, 'the owner'), 'The owner can see your name and number.');
  assert.equal(seenLine(true, 'the owner'), 'You had this number already, so no reveal was used.');
});

test('a receipt is said in two sentences, with no dash', () => {
  assert.equal(receiptWords('Thanks — our team will check this listing.'), 'Thanks. Our team will check this listing.');
  assert.equal(receiptWords('You have already reported this post.'), 'You have already reported this post.');
});
