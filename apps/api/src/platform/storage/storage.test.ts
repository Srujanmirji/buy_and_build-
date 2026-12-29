import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { StorageService } from './storage.service.js';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

async function build() {
  const root = await mkdtemp(path.join(tmpdir(), 'bnb-storage-'));
  return { storage: new StorageService(root), root };
}

test('a saved file comes back with the bytes that went in', async () => {
  const { storage, root } = await build();

  const saved = await storage.save('deliveries', PNG, 'image/png');
  const onDisk = await readFile(path.join(root, saved.key));

  assert.deepEqual(onDisk, PNG);
  assert.equal(saved.contentType, 'image/png');
  assert.equal(saved.sizeBytes, PNG.length);
});

test('the key names its folder, so a KYC document is never among the photos', async () => {
  const { storage } = await build();

  const kyc = await storage.save('kyc', PNG, 'image/png');

  assert.match(kyc.key, /^kyc\//);
});

test('two saves of identical bytes do not collide', async () => {
  // Named by content rather than at random, a driver photographing the same
  // wall twice would overwrite the first delivery's evidence.
  const { storage } = await build();

  const first = await storage.save('deliveries', PNG, 'image/png');
  const second = await storage.save('deliveries', PNG, 'image/png');

  assert.notEqual(first.key, second.key);
});

test('an SVG is refused — it is a script container, not an image', async () => {
  // Served from our own origin it could read a logged-in admin's session.
  const { storage } = await build();

  await assert.rejects(
    () => storage.save('products', Buffer.from('<svg onload="fetch(1)"/>'), 'image/svg+xml'),
    /cannot be stored/i,
  );
});

test('a file over 8MB is refused rather than filling the disk', async () => {
  const { storage } = await build();

  await assert.rejects(
    () => storage.save('deliveries', Buffer.alloc(9 * 1024 * 1024), 'image/jpeg'),
    /limit is 8MB/i,
  );
});

test('a file sent as a PDF has to start as one', async () => {
  const { storage } = await build();

  await assert.rejects(() => storage.save('kyc', Buffer.from('<html>'), 'application/pdf'), {
    code: 'PDF_UNREADABLE',
  });
  assert.equal((await storage.save('kyc', Buffer.from('%PDF-1.7'), 'application/pdf')).sizeBytes, 8);
});

test('a PDF whose header follows a few other bytes is taken, as PDF readers take it', async () => {
  const { storage } = await build();
  const after = (bytes: number) => Buffer.concat([Buffer.alloc(bytes, 10), Buffer.from('%PDF-1.4')]);

  assert.equal((await storage.save('kyc', after(1016), 'application/pdf')).sizeBytes, 1024);
  await assert.rejects(() => storage.save('kyc', after(1024), 'application/pdf'), {
    code: 'PDF_UNREADABLE',
  });
});

test('an empty file is refused', async () => {
  const { storage } = await build();

  await assert.rejects(() => storage.save('kyc', Buffer.alloc(0), 'application/pdf'), /empty/i);
});

test('a charset on the content type does not defeat the allowlist', async () => {
  const { storage } = await build();

  const saved = await storage.save('kyc', PNG, 'image/png; charset=binary');

  assert.equal(saved.contentType, 'image/png');
});

test('a key climbing out of the root is refused, not followed', async () => {
  // The oldest way to read a file that is none of the caller's business.
  const { storage, root } = await build();
  await writeFile(path.join(root, '..', 'bnb-secret.txt'), 'private');

  for (const key of [
    '../bnb-secret.txt',
    'kyc/../../bnb-secret.txt',
    '/etc/passwd',
    'kyc/%2e%2e/x.png',
    'deliveries/not-a-uuid.png',
    'nowhere/11111111-1111-1111-1111-111111111111.png',
  ]) {
    await assert.rejects(() => storage.read(key), /not a file reference/i, `allowed: ${key}`);
  }
});

test('reading something that was never there says so', async () => {
  const { storage } = await build();

  await assert.rejects(
    () => storage.read('kyc/11111111-1111-1111-1111-111111111111.pdf'),
    /not here/i,
  );
});

test('a directory shaped like a key is not served as a file', async () => {
  const { storage, root } = await build();
  const key = 'products/22222222-2222-2222-2222-222222222222.png';
  await mkdir(path.join(root, key), { recursive: true });

  await assert.rejects(() => storage.read(key), /not here/i);
});

test('removing takes the file off disk', async () => {
  const { storage } = await build();
  const saved = await storage.save('deliveries', PNG, 'image/png');

  await storage.remove(saved.key);

  await assert.rejects(() => storage.read(saved.key), /not here/i);
});

test('removing something already gone is not an error', async () => {
  // The caller wanted it gone and it is gone.
  const { storage } = await build();

  await storage.remove('kyc/33333333-3333-3333-3333-333333333333.pdf');
});

test('remove will not delete outside the root either', async () => {
  const { storage } = await build();

  await assert.rejects(() => storage.remove('../../etc/passwd'), /not a file reference/i);
});

test('a photo keeps its smaller copies beside it, and loses them with it', async () => {
  const { storage } = await build();
  const saved = await storage.save('listings', PNG, 'image/png');
  const webp = Buffer.from('RIFF....WEBP');

  assert.equal(await storage.readSized(saved.key, 480), null);

  await storage.saveSized(saved.key, 480, webp);
  const copy = await storage.readSized(saved.key, 480);
  assert.ok(copy);
  assert.equal(copy.contentType, 'image/webp');
  const chunks: Buffer[] = [];
  for await (const chunk of copy.stream) chunks.push(chunk as Buffer);
  assert.deepEqual(Buffer.concat(chunks), webp);

  await storage.remove(saved.key);
  assert.equal(await storage.readSized(saved.key, 480), null);
});

test('a sized copy is only ever made from a key this module made', async () => {
  const { storage } = await build();

  await assert.rejects(() => storage.saveSized('listings/../kyc/x.png', 480, PNG), { code: 'FILE_KEY_INVALID' });
});

test('pieces sent twice at once do not grow an upload past its size', async () => {
  // Each racer saw the file at the offset it named; appended, all of them would land.
  const { storage } = await build();
  const key = await storage.startPieces('video/mp4');
  const piece = Buffer.alloc(1024, 7);

  const results = await Promise.allSettled(Array.from({ length: 20 }, () => storage.appendPiece(key, 0, piece)));

  assert.ok(results.some((result) => result.status === 'fulfilled'));
  assert.equal(await storage.sizeOf(key), piece.length);
  await storage.appendPiece(key, piece.length, piece);
  assert.equal(await storage.sizeOf(key), 2 * piece.length);
  await assert.rejects(() => storage.appendPiece(key, 0, piece), { code: 'PIECE_OUT_OF_ORDER' });
});

test('an unfinished upload can be read and patched in place across its pieces, never lengthened', async () => {
  const { storage } = await build();
  const key = await storage.startPieces('video/mp4');
  for (const [offset, piece] of [[0, '0123'], [4, '4567'], [8, '89']] as const)
    await storage.appendPiece(key, offset, Buffer.from(piece));

  assert.equal((await storage.readPieces(key, 2, 5)).toString(), '23456');
  assert.equal((await storage.readPieces(key, 8, 10)).toString(), '89');
  await storage.patchPieces(key, 3, Buffer.from('xxxxxx'));
  assert.equal((await storage.readPieces(key, 0, 10)).toString(), '012xxxxxx9');
  await assert.rejects(() => storage.patchPieces(key, 8, Buffer.from('yyy')));
  assert.equal(await storage.sizeOf(key), 10);
});

test('replace writes over a stored file under the same key', async () => {
  const { storage } = await build();
  const saved = await storage.save('listings', Buffer.from('89504e470d0a1a0a', 'hex'), 'image/png');
  await storage.replace(saved.key, Buffer.from('new bytes'));
  const file = await storage.read(saved.key);
  const chunks: Buffer[] = [];
  for await (const chunk of file.stream) chunks.push(Buffer.from(chunk as Uint8Array));
  assert.equal(Buffer.concat(chunks).toString(), 'new bytes');
  assert.equal(file.contentType, 'image/png');
});
