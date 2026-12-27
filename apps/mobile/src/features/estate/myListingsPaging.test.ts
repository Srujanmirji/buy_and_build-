import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Listing } from '@buybuild/contracts/types';
import {
  mergePages,
  nextOffset,
  totalCount,
  walkAll,
  type ListingsPage,
} from './myListingsPaging.ts';

const row = (id: string) => ({ id }) as Listing;
const page = (ids: string[], total: number): ListingsPage => ({ items: ids.map(row), total });
const ids = (listings: readonly Listing[]) => listings.map((each) => each.id);

test('the total comes from X-Total-Count, or from what was seen when the header is missing or wrong', () => {
  assert.equal(totalCount('130', 0, 100), 130);
  assert.equal(totalCount('0', 0, 0), 0);
  assert.equal(totalCount(null, 100, 20), 120);
  for (const bad of ['', 'abc', '-3', '1.5']) assert.equal(totalCount(bad, 25, 25), 50, bad);
});

test('the next page starts after every row already fetched, and stops at the total', () => {
  assert.equal(nextOffset([]), undefined);
  assert.equal(nextOffset([page(['a', 'b'], 5)]), 2);
  assert.equal(nextOffset([page(['a', 'b'], 5), page(['c', 'd'], 5)]), 4);
  assert.equal(nextOffset([page(['a', 'b'], 5), page(['c', 'd'], 5), page(['e'], 5)]), undefined);
});

test('an empty page ends the paging even when the total says more, so Show more cannot ask forever', () => {
  assert.equal(nextOffset([page(['a', 'b'], 5), page([], 5)]), undefined);
});

test('a listing posted between two requests does not show its neighbour twice', () => {
  // "z" was posted after page one: page two starts with the row page one ended on.
  const merged = mergePages([page(['a', 'b'], 4), page(['b', 'c'], 5)]);
  assert.deepEqual(ids(merged.items), ['a', 'b', 'c']);
  assert.equal(merged.total, 5);
  // The offset counts rows fetched, not rows shown, so the one after "c" is not skipped.
  assert.equal(nextOffset([page(['a', 'b'], 4), page(['b', 'c'], 5)]), 4);
  assert.equal(merged.hasMore, true);
});

test('hasMore is false once everything is fetched, and for no pages', () => {
  assert.equal(mergePages([page(['a', 'b'], 2)]).hasMore, false);
  assert.deepEqual(mergePages([]), { items: [], total: 0, hasMore: false });
});

test('walkAll reads page after page without skipping or repeating a row', async () => {
  const all = ['a', 'b', 'c', 'd', 'e'];
  const asked: number[] = [];
  const result = await walkAll(async (offset) => {
    asked.push(offset);
    return page(all.slice(offset, offset + 2), all.length);
  });
  assert.deepEqual(ids(result), all);
  assert.deepEqual(asked, [0, 2, 4]);
});

test('walkAll stops on an empty page even if the total is stale', async () => {
  const result = await walkAll(async (offset) =>
    offset === 0 ? page(['a', 'b'], 9) : page([], 9),
  );
  assert.deepEqual(ids(result), ['a', 'b']);
});

test('walkAll passes a failure on instead of returning a short list', async () => {
  await assert.rejects(
    walkAll(async (offset) => {
      if (offset > 0) throw new Error('offline');
      return page(['a', 'b'], 4);
    }),
    /offline/,
  );
});
