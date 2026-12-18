import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { restripMedia } from './backfill-media-location.js';
import { StorageService } from './storage.service.js';

const GPS = Buffer.from('+12.9716+077.5946/', 'latin1');

function box(type: string, ...content: Buffer[]): Buffer {
  const body = Buffer.concat(content);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}

async function bytesOf(storage: StorageService, key: string): Promise<Buffer> {
  const file = await storage.read(key);
  const chunks: Buffer[] = [];
  for await (const chunk of file.stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

const MDAT = box('mdat', Buffer.alloc(64, 9));
const FTYP = box('ftyp', Buffer.from('isom\0\0\0\0isom', 'latin1'));

async function setup() {
  const storage = new StorageService(await mkdtemp(path.join(tmpdir(), 'bnb-restrip-media-')));
  const leakyVideo = Buffer.concat([FTYP, box('moov', box('udta', box('\xa9xyz', GPS))), MDAT]);
  const cleanVideo = Buffer.concat([FTYP, box('moov', box('udta', box('free', Buffer.alloc(GPS.length)))), MDAT]);
  // Videos are only stored the way an upload stores them: in pieces, then promoted.
  const publish = async (bytes: Buffer) => {
    const key = await storage.startPieces('video/mp4');
    await storage.appendPiece(key, 0, bytes);
    return storage.promote(key, 'listings');
  };
  return { storage, leaky: await publish(leakyVideo), clean: await publish(cleanVideo), leakyVideo };
}

test('a published video keeps its location until the backfill runs; a dry run only counts', async () => {
  const { storage, leaky, clean, leakyVideo } = await setup();

  const dry = await restripMedia([leaky, clean], storage, true);
  assert.deepEqual(dry.changed, [leaky]);
  assert.equal((await bytesOf(storage, leaky)).includes(GPS), true);

  const report = await restripMedia([leaky, clean, 'listings/missing.mp4'], storage, false);
  assert.deepEqual(report.changed, [leaky]);
  assert.equal(report.unchanged, 1);
  assert.deepEqual(report.failed.map((failure) => failure.key), ['listings/missing.mp4']);
  const after = await bytesOf(storage, leaky);
  assert.equal(after.includes(GPS), false);
  assert.equal(after.length, leakyVideo.length);
  assert.deepEqual(after.subarray(after.length - MDAT.length), MDAT);
});

test('running it again changes nothing', async () => {
  const { storage, leaky } = await setup();
  await restripMedia([leaky], storage, false);
  const again = await restripMedia([leaky], storage, false);
  assert.deepEqual(again.changed, []);
  assert.equal(again.unchanged, 1);
});
