import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { erasureRecorder } from '../../account-deletion-modules.js';
import { StorageService } from '../../platform/storage/storage.service.js';
import { AccountDeletionService, type AccountDeletionModules } from './account-deletion.service.js';

const ID = '11111111-1111-4111-8111-111111111111';

/** The deletion as main.ts wires it, over a repository that erases, finds nothing, or fails. */
function deletion(
  storage: Pick<StorageService, 'recordErasedAccount'>,
  erase: () => Promise<{ storageKeys: string[] } | null>,
  files: Partial<AccountDeletionModules> = {},
) {
  return new AccountDeletionService(
    { requireUser: async () => assert.fail(), verifyFreshOtp: async () => assert.fail() },
    { eraseAccount: erase, findSellerId: async () => null },
    {
      countOpenOrders: async () => 0,
      unpaidSellerBalancePaise: async () => 0,
      unpaidAgentRupees: async () => 0,
      erasers: [],
      removeFile: async () => {},
      onFileRemovalFailed: () => {},
      recordErased: (userId) => storage.recordErasedAccount(userId),
      ...files,
    },
  );
}

test('an erased account is recorded outside the database, and only one that was erased', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-erased-'));
  try {
    const storage = new StorageService(root);

    await deletion(storage, async () => null).eraseRestored(ID);
    await assert.rejects(
      deletion(storage, async () => {
        throw new Error('rolled back');
      }).eraseRestored(ID),
    );
    await assert.rejects(readdir(path.join(root, 'erased-accounts')), { code: 'ENOENT' });

    await deletion(storage, async () => ({ storageKeys: [] })).eraseRestored(ID);

    assert.deepEqual(await readdir(path.join(root, 'erased-accounts')), [ID]);
    const when = await readFile(path.join(root, 'erased-accounts', ID), 'utf8');
    assert.ok(!Number.isNaN(Date.parse(when)));
    // Not a file key, so no route that serves files can be given it.
    await assert.rejects(storage.read(`erased-accounts/${ID}`), { code: 'FILE_KEY_INVALID' });
    await assert.rejects(storage.recordErasedAccount('../kyc'), { code: 'FILE_KEY_INVALID' });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('the erased id is in the log before the note is written, and again if the write fails', async () => {
  const lines: string[] = [];
  const log = (level: string) => (fields: object, message: string) =>
    void lines.push(`${level} ${message} ${JSON.stringify(fields)}`);
  let fail: (error: Error) => void = () => {};
  const storage = {
    recordErasedAccount: () => new Promise<void>((_, reject) => (fail = reject)),
  };

  const recording = erasureRecorder(storage, { info: log('info'), error: log('error') })(ID);
  assert.equal(lines.length, 1, 'a stop during the write must leave the id behind');
  assert.match(lines[0]!, new RegExp(`^info account deletion: erased .*${ID}`));

  fail(new Error('storage is down'));
  await recording;
  assert.match(lines[1]!, new RegExp(`^error account deletion: not recorded for restores.*${ID}`));
});

test('files are removed while the note is written, so a slow store is waited for once', async () => {
  const removed: string[] = [];
  let written: () => void = () => {};
  const done = deletion(
    { recordErasedAccount: () => new Promise<void>((resolve) => (written = resolve)) },
    async () => ({ storageKeys: ['a'] }),
    { removeFile: async (key) => void removed.push(key) },
  ).eraseRestored(ID);

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(removed, ['a']);
  written();
  assert.equal(await done, true);
});

test('a slow store does not hold the answer: the files left are already queued', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  let removed = 0;
  const storageKeys = Array.from({ length: 35 }, (_, index) => `file-${index}`);
  const erased = await deletion(
    { recordErasedAccount: async () => {} },
    async () => ({ storageKeys }),
    {
      removeFile: async () => {
        removed += 1;
        // Ten at once: a batch takes four seconds.
        if (removed % 10 === 0) t.mock.timers.tick(4_000);
      },
    },
  ).eraseRestored(ID);

  assert.equal(erased, true);
  assert.equal(removed, 20);
});
