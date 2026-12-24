import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zListingSearchResult } from '@buybuild/contracts/schemas';
import { readableList } from './readableList.ts';

/** A stand-in with the same answer shape as a generated schema. */
const schema = {
  safeParse: (value: unknown) => {
    const { items } = value as { items: { kind: string }[] };
    const issues = items.flatMap((item, index) => (item.kind === 'new' ? [{ path: ['items', index, 'kind'] }] : []));
    return issues.length ? { success: false, error: { issues } } : { success: true, data: value as { items: { kind: string }[] } };
  },
};

test('one entry an old app cannot read leaves the others on the page, and is still counted', () => {
  const read = readableList(schema, { items: [{ kind: 'villa' }, { kind: 'new' }, { kind: 'plot' }] });
  assert.deepEqual(read, { data: { items: [{ kind: 'villa' }, { kind: 'plot' }] }, received: 3, dropped: 1 });
});

test('a list with nothing readable is a failure, not an empty page', () => {
  assert.equal(readableList(schema, { items: [{ kind: 'new' }] }), null);
});

test('an empty list is an empty list', () => {
  assert.deepEqual(readableList(zListingSearchResult, { items: [], total: 0 }), {
    data: { items: [], total: 0 },
    received: 0,
    dropped: 0,
  });
});

test('a wrong answer around the list is refused', () => {
  assert.equal(readableList(zListingSearchResult, { items: [] }), null);
  assert.equal(readableList(zListingSearchResult, null), null);
  assert.equal(readableList(zListingSearchResult, { items: [{}], total: 'many' }), null);
});
