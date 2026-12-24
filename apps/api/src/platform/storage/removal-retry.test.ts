import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

import type { Blobs } from './blobs.js';
import { StorageService } from './storage.service.js';

/** A storage service that is up for everything except deleting. */
const cannotDelete = {
  async remove() {
    throw new Error('R2 is not answering');
  },
} as unknown as Blobs;

test('a file that will not delete is handed on to be tried again, not thrown at the person', async () => {
  const handedOn: string[] = [];
  const storage = new StorageService(cannotDelete, async (key) => void handedOn.push(key));
  const key = `kyc/${randomUUID()}.pdf`;

  await storage.remove(key);

  assert.deepEqual(handedOn, [key]);
});

test('the retry itself hears the failure, so it keeps the key', async () => {
  const storage = new StorageService(cannotDelete, async () => {});

  await assert.rejects(storage.removeNow(`kyc/${randomUUID()}.pdf`), /not answering/);
});

test('with nowhere to keep the key, a failed delete still fails', async () => {
  const storage = new StorageService(cannotDelete);

  await assert.rejects(storage.remove(`kyc/${randomUUID()}.pdf`), /not answering/);
});

test('a key that is not ours is refused and never kept', async () => {
  const handedOn: string[] = [];
  const storage = new StorageService(cannotDelete, async (key) => void handedOn.push(key));

  await assert.rejects(storage.remove('../secrets'), { code: 'FILE_KEY_INVALID' });
  assert.deepEqual(handedOn, []);
});
