import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listState } from './listState.ts';

test('a list is loading, failed, empty or populated', () => {
  assert.equal(listState(undefined, null), 'loading');
  assert.equal(listState(undefined, new Error('No signal')), 'error');
  assert.equal(listState([], null), 'empty');
  assert.equal(listState([1], null), 'ready');
});

test('offline keeps the old data on screen', () => {
  assert.equal(listState([1], new Error('No signal')), 'ready');
});
