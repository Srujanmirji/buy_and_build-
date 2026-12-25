import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountBlock } from './accountBlock.ts';

test('a blocked account says since when, with the year, and why', () => {
  assert.deepEqual(
    accountBlock({ blockedAt: '2026-12-22T06:30:00.000Z', blockedReason: ' Spam listings. ' }),
    { since: 'Since 22 December 2026', reason: 'Spam listings.' },
  );
});

test('nobody else is told anything', () => {
  assert.equal(accountBlock(null), null);
  assert.equal(accountBlock(undefined), null);
  assert.equal(accountBlock({}), null);
  assert.equal(accountBlock({ blockedAt: null, blockedReason: null }), null);
});

test('a block with no reason or an unreadable date is still a block', () => {
  assert.deepEqual(accountBlock({ blockedAt: 'soon', blockedReason: null }), {
    since: '',
    reason: '',
  });
});
