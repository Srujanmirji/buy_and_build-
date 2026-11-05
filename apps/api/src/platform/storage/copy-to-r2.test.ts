import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { copyToR2 } from './copy-to-r2.js';

const PHOTO = 'listings/11111111-1111-1111-1111-111111111111.jpg';
const KYC = 'kyc/22222222-2222-2222-2222-222222222222.pdf';
const PENDING = 'uploads/33333333-3333-3333-3333-333333333333.mp4';

async function volume() {
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-copy-'));
  for (const [key, body] of [
    [PHOTO, 'photo'],
    [KYC, 'kyc!'],
    [PENDING, 'half'],
    ['notes.txt', 'x'],
  ]) {
    await mkdir(path.dirname(path.join(root, key)), { recursive: true });
    await writeFile(path.join(root, key), body);
  }
  return root;
}

function bucket(already: Record<string, number> = {}) {
  const put: Array<{ key: string; type: string; body: string }> = [];
  return {
    put,
    target: {
      put: async (key: string, bytes: Buffer, type: string) => {
        put.push({ key, type, body: bytes.toString() });
      },
      sizeIfPresent: async (key: string) => already[key] ?? null,
    },
  };
}

test('every stored file goes up under its own key and type; strays and half-uploads stay behind', async () => {
  const root = await volume();
  const fake = bucket();

  const report = await copyToR2(root, fake.target);

  assert.deepEqual(
    fake.put.sort((a, b) => a.key.localeCompare(b.key)),
    [
      { key: KYC, type: 'application/pdf', body: 'kyc!' },
      { key: PHOTO, type: 'image/jpeg', body: 'photo' },
    ],
  );
  assert.deepEqual(report.skipped.sort(), ['notes.txt', PENDING]);
  assert.equal(report.failed.length, 0);
});

test('running it again copies only what is missing or different', async () => {
  const root = await volume();
  const fake = bucket({ [PHOTO]: 5, [KYC]: 1 });

  const report = await copyToR2(root, fake.target);

  assert.deepEqual(report.copied, [KYC]);
  assert.equal(report.alreadyThere, 1);
});

test('a dry run counts and sends nothing', async () => {
  const fake = bucket();
  const report = await copyToR2(await volume(), fake.target, true);

  assert.equal(report.copied.length, 2);
  assert.equal(fake.put.length, 0);
});

test('one failed file is reported and the rest still go', async () => {
  const fake = bucket();
  const target = {
    ...fake.target,
    put: async (key: string, bytes: Buffer, type: string) => {
      if (key === KYC) throw new Error('network');
      await fake.target.put(key, bytes, type);
    },
  };

  const report = await copyToR2(await volume(), target);

  assert.deepEqual(report.failed, [{ key: KYC, reason: 'network' }]);
  assert.deepEqual(report.copied, [PHOTO]);
});
