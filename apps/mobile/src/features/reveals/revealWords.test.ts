import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canSeeYou, limitTitle, meterBars, receiptWords, revealsLeft } from './revealWords.ts';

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
  assert.equal(revealsLeft(4), '4 free numbers left this month');
  assert.equal(revealsLeft(1), '1 free number left this month');
  assert.equal(revealsLeft(0), '0 free numbers left this month');
  assert.equal(limitTitle(5), 'You opened all 5 this month');
  assert.equal(limitTitle(1), 'You opened your free number this month');
});

test('after a reveal it says who can now see the person', () => {
  assert.equal(canSeeYou('the owner'), 'The owner can see you too');
});

test('a receipt is said in two sentences, with no dash', () => {
  assert.equal(receiptWords('Thanks — our team will check this listing.'), 'Thanks. Our team will check this listing.');
  assert.equal(receiptWords('You have already reported this post.'), 'You have already reported this post.');
});
