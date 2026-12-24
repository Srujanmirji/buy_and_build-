import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';

import { R2Blobs, r2Settings } from './r2-blobs.js';
import { StorageService } from './storage.service.js';
import { stripMediaLocation } from './strip-media-location.js';

/** An in-memory bucket answering the five commands R2Blobs sends. */
function fakeBucket() {
  const objects = new Map<string, { body: Buffer; type?: string }>();
  const traffic = { putBytes: 0 };
  const client = {
    async send(command: unknown) {
      const input = (command as { input: Record<string, unknown> }).input;
      const key = input.Key as string;
      if (command instanceof PutObjectCommand) {
        traffic.putBytes += (input.Body as Buffer).length;
        objects.set(key, {
          body: Buffer.from(input.Body as Buffer),
          type: input.ContentType as string,
        });
        return {};
      }
      if (command instanceof GetObjectCommand) {
        const found = objects.get(key);
        if (!found) throw Object.assign(new Error('missing'), { name: 'NoSuchKey' });
        const match = (input.Range as string | undefined)?.match(/^bytes=(\d+)-(\d+)$/);
        const body = match
          ? found.body.subarray(Number(match[1]), Number(match[2]) + 1)
          : found.body;
        return {
          Body: Readable.from([body]),
          ContentLength: body.length,
          ContentRange: match ? `bytes ${match[1]}-${match[2]}/${found.body.length}` : undefined,
        };
      }
      if (command instanceof DeleteObjectCommand) {
        objects.delete(key);
        return {};
      }
      if (command instanceof DeleteObjectsCommand) {
        for (const item of (input.Delete as { Objects: { Key: string }[] }).Objects)
          objects.delete(item.Key);
        return {};
      }
      if (command instanceof ListObjectsV2Command) {
        const prefix = input.Prefix as string;
        return {
          Contents: [...objects]
            .filter(([name]) => name.startsWith(prefix))
            .map(([name, value]) => ({ Key: name, Size: value.body.length })),
        };
      }
      throw new Error('unexpected command');
    },
  };
  const blobs = new R2Blobs(
    { accountId: 'a', accessKeyId: 'k', secretAccessKey: 's', bucket: 'b' },
    client,
  );
  return { objects, traffic, storage: new StorageService(blobs) };
}

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

async function text(stream: Readable): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks).toString();
}

test('a saved file goes up with its type and comes back whole', async () => {
  const { objects, storage } = fakeBucket();
  const saved = await storage.save('listings', PNG, 'image/png');

  assert.equal(objects.get(saved.key)?.type, 'image/png');
  const file = await storage.read(saved.key);
  assert.equal(file.sizeBytes, PNG.length);
  assert.equal(file.contentType, 'image/png');
});

test('a range reads part of the file but reports the whole size, so players can seek', async () => {
  const { storage } = fakeBucket();
  const key = await storage.startPieces('video/mp4');
  await storage.appendPiece(key, 0, Buffer.from('0123456789'));
  const finished = await storage.promote(key, 'listings');

  const part = await storage.read(finished, { start: 2, end: 4 });
  assert.equal(await text(part.stream), '234');
  assert.equal(part.sizeBytes, 10);
});

test('pieces join in order, and a piece out of order is refused', async () => {
  const { objects, storage } = fakeBucket();
  const key = await storage.startPieces('audio/webm');
  assert.equal(await storage.sizeOf(key), 0);
  await storage.appendPiece(key, 0, Buffer.from('abc'));
  await assert.rejects(() => storage.appendPiece(key, 0, Buffer.from('abc')), /starting at byte 3/);
  for (let piece = 1; piece < 12; piece += 1)
    await storage.appendPiece(key, piece * 3, Buffer.from('abc'));
  assert.equal(await storage.sizeOf(key), 36);

  assert.equal((await storage.headOfPieces(key, 2)).toString(), 'ab');

  const finished = await storage.promote(key, 'listings');

  assert.equal(await text((await storage.read(finished)).stream), 'abc'.repeat(12));
  assert.equal(objects.get(finished)?.type, 'audio/webm');
  // The pieces are gone once joined.
  assert.deepEqual([...objects.keys()], [finished]);
});

test('joining may leave the pieces, for a caller that removes them itself', async () => {
  const { objects, storage } = fakeBucket();
  const key = await storage.startPieces('video/mp4');
  await storage.appendPiece(key, 0, Buffer.from('abc'));

  const finished = await storage.promote(key, 'listings', true);

  assert.equal(await text((await storage.read(finished)).stream), 'abc');
  assert.equal(await storage.sizeOf(key), 3);
  await storage.remove(key);
  assert.deepEqual([...objects.keys()], [finished]);
});

test('pieces sent twice at once land on one part, so an upload never outgrows its size', async () => {
  const { storage } = fakeBucket();
  const key = await storage.startPieces('video/mp4');

  await Promise.allSettled(Array.from({ length: 20 }, () => storage.appendPiece(key, 0, Buffer.from('abc'))));

  assert.equal(await storage.sizeOf(key), 3);
});

test('removing an unfinished upload takes its pieces with it', async () => {
  const { objects, storage } = fakeBucket();
  const key = await storage.startPieces('video/webm');
  await storage.appendPiece(key, 0, Buffer.from('x'));

  await storage.remove(key);

  assert.equal(objects.size, 0);
});

test('a missing file says so, and a bad key never reaches the bucket', async () => {
  const { storage } = fakeBucket();
  await assert.rejects(
    () => storage.read('kyc/11111111-1111-1111-1111-111111111111.pdf'),
    /not here/i,
  );
  await assert.rejects(() => storage.read('../kyc/x.pdf'), /not a file reference/i);
});

test('R2 is on only with all four settings; some of them is a mistake', () => {
  assert.equal(r2Settings({}), null);
  assert.deepEqual(
    r2Settings({
      R2_ACCOUNT_ID: 'a',
      R2_ACCESS_KEY_ID: 'k',
      R2_SECRET_ACCESS_KEY: 's',
      R2_BUCKET: 'b',
    }),
    { accountId: 'a', accessKeyId: 'k', secretAccessKey: 's', bucket: 'b' },
  );
  assert.throws(() => r2Settings({ R2_BUCKET: 'b' }), /all four/);
});

test('an unfinished upload can be read and patched in place across its pieces, never lengthened', async () => {
  const { storage } = fakeBucket();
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
  const { storage } = fakeBucket();
  const saved = await storage.save('listings', Buffer.from('89504e470d0a1a0a', 'hex'), 'image/png');
  await storage.replace(saved.key, Buffer.from('new bytes'));
  const file = await storage.read(saved.key);
  const chunks: Buffer[] = [];
  for await (const chunk of file.stream) chunks.push(Buffer.from(chunk as Uint8Array));
  assert.equal(Buffer.concat(chunks).toString(), 'new bytes');
  assert.equal(file.contentType, 'image/png');
});

test('a video in R2 pieces loses its filming location in place, even where a box straddles two pieces', async () => {
  const { storage } = fakeBucket();
  const box = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length + 8, 0);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body]);
  };
  const gps = Buffer.from('+12.9716+077.5946/', 'latin1');
  const video = Buffer.concat([
    box('ftyp', Buffer.from('isomisom', 'latin1')),
    box('moov', box('udta', box('\xa9xyz', gps))),
    box('mdat', Buffer.alloc(40, 9)),
  ]);
  const key = await storage.startPieces('video/mp4');
  for (let at = 0; at < video.length; at += 7) await storage.appendPiece(key, at, video.subarray(at, at + 7));

  await stripMediaLocation(
    {
      size: video.length,
      read: (start, length) => storage.readPieces(key, start, length),
      write: (offset, bytes) => storage.patchPieces(key, offset, bytes),
    },
    'video/mp4',
  );
  const finished = await storage.promote(key, 'listings');
  const chunks: Buffer[] = [];
  for await (const chunk of (await storage.read(finished)).stream) chunks.push(Buffer.from(chunk as Uint8Array));
  const after = Buffer.concat(chunks);

  assert.equal(after.length, video.length);
  assert.equal(after.includes(gps), false);
  assert.deepEqual(after.subarray(after.length - 48), video.subarray(video.length - 48));
});

test('blanking a large location box in R2 puts each stored piece back once, not once per small write', async () => {
  const { storage, traffic } = fakeBucket();
  const box = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length + 8, 0);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body]);
  };
  const video = Buffer.concat([
    box('ftyp', Buffer.from('isomisom', 'latin1')),
    box('moov', box('udta', box('\xa9xyz', Buffer.alloc(11 * 1024 * 1024, 0x41)))),
  ]);
  const piece = 3 * 1024 * 1024; // VIDEO_PIECE_BYTES
  const key = await storage.startPieces('video/mp4');
  for (let at = 0; at < video.length; at += piece) await storage.appendPiece(key, at, video.subarray(at, at + piece));
  traffic.putBytes = 0;

  await stripMediaLocation(
    {
      size: video.length,
      read: (start, length) => storage.readPieces(key, start, length),
      write: (offset, bytes) => storage.patchPieces(key, offset, bytes),
    },
    'video/mp4',
  );

  assert.ok(traffic.putBytes <= video.length, `put ${traffic.putBytes} bytes to blank a ${video.length}-byte file`);
  assert.equal(Buffer.concat([await storage.readPieces(key, 0, video.length)]).includes(Buffer.alloc(64, 0x41)), false);
});
