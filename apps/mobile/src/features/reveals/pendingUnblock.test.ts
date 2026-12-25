import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BlockedPerson } from '@buybuild/contracts/types';
import { createPendingUnblock } from './pendingUnblock.ts';

const person = (id: string): BlockedPerson => ({ id, label: `Person ${id}`, blockedAt: '2026-12-20T10:00:00.000Z' });

function queue() {
  const sent: string[] = [];
  const shown: (string | null)[] = [];
  const pending = createPendingUnblock(
    (each) => sent.push(each.id),
    (each) => shown.push(each?.id ?? null),
  );
  return { sent, shown, pending };
}

test('an unblock waits, so Undo can take it back without telling the server', () => {
  const { sent, shown, pending } = queue();
  pending.start(person('a'));
  assert.deepEqual(sent, []);

  pending.undo();
  pending.flush();

  assert.deepEqual(sent, []);
  assert.deepEqual(shown, ['a', null]);
});

test('leaving the page sends it, once', () => {
  const { sent, pending } = queue();
  pending.start(person('a'));
  pending.flush();
  pending.flush();
  assert.deepEqual(sent, ['a']);
});

test('the next unblock sends the one before and offers Undo for itself', () => {
  const { sent, shown, pending } = queue();
  pending.start(person('a'));
  pending.start(person('b'));
  assert.deepEqual(sent, ['a']);
  assert.equal(shown.at(-1), 'b');
});
