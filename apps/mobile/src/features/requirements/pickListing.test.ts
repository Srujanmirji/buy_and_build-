import assert from 'node:assert/strict';
import { test } from 'node:test';
import { liveListings, pickedListing } from './pickListing.ts';

const listing = (
  listingCode: string,
  status: 'published' | 'paused' | 'draft' | 'expired' | 'unavailable',
) => ({
  listingCode,
  status,
});
const MINE = [
  listing('A', 'published'),
  listing('B', 'paused'),
  listing('C', 'draft'),
  listing('D', 'unavailable'),
  listing('E', 'expired'),
];

test('only live listings can be sent with an answer, as the server requires', () => {
  assert.deepEqual(
    liveListings(MINE).map((each) => each.listingCode),
    ['A'],
  );
});

test('a chosen listing that is no longer live is not sent', () => {
  assert.equal(pickedListing(MINE, 'A')?.listingCode, 'A');
  assert.equal(pickedListing(MINE, 'B'), undefined);
  assert.equal(pickedListing(MINE, null), undefined);
});
