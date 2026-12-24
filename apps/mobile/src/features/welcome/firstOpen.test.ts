import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFirstOpen } from './firstOpen.ts';

function phone(token: string | null = null) {
  const kept = new Map<string, string>();
  return createFirstOpen(
    { getItemAsync: async (key) => kept.get(key) ?? null, setItemAsync: async (key, value) => void kept.set(key, value) },
    async () => token,
  );
}

test('the welcome shows until it has been seen', async () => {
  const first = phone();
  assert.equal(await first.isFirstOpen(), true);
  await first.markSeen();
  assert.equal(await first.isFirstOpen(), false);
});

test('someone already signed in is not welcomed after an update', async () => {
  assert.equal(await phone('token').isFirstOpen(), false);
});

test('a phone whose storage fails opens the app, and marking it seen does not throw', async () => {
  const fail = async () => Promise.reject(new Error('no keystore'));
  const broken = createFirstOpen({ getItemAsync: fail, setItemAsync: fail }, async () => null);
  assert.equal(await broken.isFirstOpen(), false);
  await broken.markSeen();
});
