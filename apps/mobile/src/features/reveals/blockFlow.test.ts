import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import type { BlockRequest, BlockedPerson } from '@buybuild/contracts/types';
import { blockThen } from './blockFlow.ts';

const request: BlockRequest = { from: 'requirement', ref: 'r1' };
const person: BlockedPerson = {
  id: 'b1',
  label: 'Buyer looking in Hubballi',
  blockedAt: '2026-12-23T00:00:00Z',
};

test('the alert still comes when the card unmounts while its list is being refetched', async () => {
  let unmount = () => {};
  const observer = new MutationObserver(new QueryClient(), {
    mutationFn: async (_request: BlockRequest) => person,
    // As useBlock does: the refetch removes the card before the mutation settles.
    onSuccess: async () => unmount(),
  });
  unmount = observer.subscribe(() => {});
  const told: BlockedPerson[] = [];

  await blockThen(
    (body) => observer.mutate(body),
    request,
    (blocked) => told.push(blocked),
  );

  assert.deepEqual(told, [person]);
});

test('a refused block says nothing and does not throw', async () => {
  let told = 0;
  await blockThen(
    () => Promise.reject(new Error('refused')),
    request,
    () => {
      told += 1;
    },
  );
  assert.equal(told, 0);
});

test('Undo still runs, and refreshes, after the card it was offered from has gone', async () => {
  const done: string[] = [];
  const observer = new MutationObserver(new QueryClient(), {
    mutationFn: async (blockId: string) => {
      done.push(`unblock ${blockId}`);
    },
    onSuccess: () => done.push('refresh'),
  });
  observer.subscribe(() => {})();

  await observer.mutate(person.id);

  assert.deepEqual(done, ['unblock b1', 'refresh']);
});
