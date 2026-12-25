import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergePages, visiblePages } from './pages.ts';

const coded = (listingCode: string) => ({ listingCode });
const many = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => coded(`${prefix}-${i}`));

test('pages join into one list, and the next page starts after what was fetched', () => {
  const merged = mergePages([
    { items: [coded('A'), coded('B')], total: 5 },
    { items: [coded('C'), coded('D')], total: 5 },
  ]);

  assert.deepEqual(
    merged.items.map((item) => item.listingCode),
    ['A', 'B', 'C', 'D'],
  );
  assert.equal(merged.nextOffset, 4);
});

test('a business pushed onto the next page by a new one is shown once', () => {
  const merged = mergePages([
    { items: [coded('A'), coded('B')], total: 4 },
    { items: [coded('B'), coded('C')], total: 4 },
  ]);

  assert.deepEqual(
    merged.items.map((item) => item.listingCode),
    ['A', 'B', 'C'],
  );
  assert.equal(merged.nextOffset, null, 'four fetched of four: nothing left');
});

test('everything loaded, or an empty page, means no next page', () => {
  assert.equal(mergePages([{ items: [coded('A')], total: 1 }]).nextOffset, null);
  assert.equal(mergePages([{ items: [], total: 3 }]).nextOffset, null);
  assert.equal(mergePages([]).nextOffset, null);
});

test('two full pages of listings out of 130 ask for the third at 120', () => {
  const merged = mergePages([
    { items: many('P1', 60), total: 130 },
    { items: many('P2', 60), total: 130 },
  ]);

  assert.equal(merged.items.length, 120);
  assert.equal(merged.total, 130);
  assert.equal(merged.nextOffset, 120);
});

test('a listing repeated across pages is shown once, and paging still moves on', () => {
  const first = many('P1', 60);
  const merged = mergePages([
    { items: first, total: 130 },
    { items: [first[59]!, ...many('P2', 59)], total: 130 },
  ]);

  assert.equal(merged.items.length, 119);
  assert.equal(merged.nextOffset, 120, 'counts what the server sent, not what is shown');
});

test('the next page starts after what the server sent, not after what this app could read', () => {
  const merged = mergePages([{ items: many('P1', 59), received: 60, total: 130 }]);

  assert.equal(merged.nextOffset, 60);
});

test('an empty last page stops paging, even when the total says more', () => {
  const merged = mergePages([
    { items: many('P1', 60), total: 130 },
    { items: [], total: 130 },
  ]);

  assert.equal(merged.items.length, 60);
  assert.equal(merged.nextOffset, null);
});

test('a page that adds nothing new stops paging, so a capped offset cannot loop', () => {
  // Past its offset cap the server sends the last page again. Every listing on
  // it is already shown, so there is nothing more to load.
  const last = many('P1', 60);
  const merged = mergePages([
    { items: last, total: 20_000 },
    { items: last, total: 20_000 },
  ]);

  assert.equal(merged.items.length, 60);
  assert.equal(merged.nextOffset, null);
});

test('what blocked people posted is left out, and the count says what is left', () => {
  const page = visiblePages([{ items: [coded('A'), coded('B'), coded('C')], total: 5 }], new Set(['B']));

  assert.deepEqual(page.items, [coded('A'), coded('C')]);
  assert.equal(page.total, 4);
  assert.equal(page.isLastPageHidden, false);
});

test('a page hidden whole is stepped over, from the offset the server counts', () => {
  const hidden = visiblePages([{ items: many('P1', 60), total: 130 }], new Set(many('P1', 60).map((item) => item.listingCode)));

  assert.deepEqual(hidden.items, []);
  assert.equal(hidden.total, 70);
  assert.equal(hidden.nextOffset, 60);
  assert.equal(hidden.isLastPageHidden, true);
});

test('everything hidden and nothing more to load counts as none', () => {
  const page = visiblePages([{ items: [coded('A')], total: 1 }], new Set(['A']));

  assert.equal(page.total, 0);
  assert.equal(page.nextOffset, null);
});

test('with nobody blocked, or before anything loads, nothing is hidden', () => {
  assert.deepEqual(visiblePages([{ items: [coded('A')], total: 1 }], new Set()).items, [coded('A')]);
  assert.equal(visiblePages([], new Set()).isLastPageHidden, false);
  assert.equal(visiblePages([{ items: [], total: 0 }], new Set()).isLastPageHidden, false);
});
