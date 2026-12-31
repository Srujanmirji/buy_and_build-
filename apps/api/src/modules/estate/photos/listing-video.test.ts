import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { StorageService } from '../../../platform/storage/storage.service.js';

import { parseRange } from './listing-video.routes.js';
import {
  LISTING_VOICE_OVER,
  MAX_VIDEO_BYTES,
  VIDEO_PIECE_BYTES,
  ListingVideoService,
} from './listing-video.service.js';

test('reads the byte ranges players ask for', () => {
  assert.deepEqual(parseRange('bytes=0-', 1000), { start: 0, end: 999 });
  assert.deepEqual(parseRange('bytes=100-199', 1000), { start: 100, end: 199 });
  // An end past the file is clipped, as browsers expect.
  assert.deepEqual(parseRange('bytes=900-5000', 1000), { start: 900, end: 999 });
  assert.equal(parseRange('bytes=1000-', 1000), null);
  assert.equal(parseRange('bytes=-500', 1000), null);
  assert.equal(parseRange(undefined, 1000), null);
});

function build(
  options: { owner?: string; status?: string; arrived?: number; upload?: { listingId: string } | null; isVoiceOver?: boolean; isGoneAfterPiece?: boolean } = {},
) {
  const calls: Record<string, unknown[]> = { appendPiece: [], startVideo: [], finishVideo: [], remove: [] };
  const repository = {
    async findVideo() {
      return null;
    },
    async findListingOwner() {
      return { postedByUserId: options.owner ?? 'owner-1', status: options.status ?? 'published' };
    },
    async startVideo(...args: unknown[]) {
      calls.startVideo.push(args);
      return { id: 'up-1', staleKeys: ['uploads/old.mp4'] };
    },
    async findVideoUpload() {
      return options.upload === null || (options.isGoneAfterPiece && calls.appendPiece.length > 0)
        ? null
        : {
            listingId: options.upload?.listingId ?? 'lst-1',
            storageKey: 'uploads/a.mp4',
            contentType: options.isVoiceOver ? 'audio/webm' : 'video/mp4',
            sizeBytes: 5_000_000,
          };
    },
    async finishVideo(...args: unknown[]) {
      calls.finishVideo.push(args);
      return ['listings/old.mp4'];
    },
  };
  const storage = {
    async startPieces() {
      return 'uploads/a.mp4';
    },
    async appendPiece(...args: unknown[]) {
      calls.appendPiece.push(args);
      return 0;
    },
    async sizeOf() {
      return options.arrived ?? 5_000_000;
    },
    async headOfPieces() {
      return options.isVoiceOver ? Buffer.from([0x1a, 0x45, 0xdf, 0xa3]) : Buffer.from('\0\0\0\x18ftypisom', 'latin1');
    },
    async readPieces() {
      return Buffer.alloc(0);
    },
    async patchPieces() {},
    async promote() {
      return 'listings/new.mp4';
    },
    async remove(key: string) {
      calls.remove.push(key);
    },
  };
  const service = options.isVoiceOver
    ? new ListingVideoService(repository as never, storage as never, LISTING_VOICE_OVER)
    : new ListingVideoService(repository as never, storage as never);
  return { service, calls };
}

test('starts an upload for the owner and clears an abandoned one', async () => {
  const { service, calls } = build();

  const upload = await service.start('lst-1', 'owner-1', { contentType: 'video/mp4', sizeBytes: 5_000_000 });

  assert.deepEqual(upload, { uploadId: 'up-1', pieceBytes: VIDEO_PIECE_BYTES });
  assert.deepEqual(calls.remove, ['uploads/old.mp4']);
});

test('refuses a video over 50MB, the wrong type, or someone else’s listing', async () => {
  const { service } = build();

  await assert.rejects(() => service.start('lst-1', 'owner-1', { contentType: 'video/mp4', sizeBytes: MAX_VIDEO_BYTES + 1 }), /up to 50MB/);
  await assert.rejects(() => service.start('lst-1', 'owner-1', { contentType: 'video/quicktime', sizeBytes: 10 }), /MP4 or WebM/);
  await assert.rejects(() => service.start('lst-1', 'stranger', { contentType: 'video/mp4', sizeBytes: 10 }), /No such listing/);
});

test('writes each piece at its own offset, and never past the end', async () => {
  const { service, calls } = build();

  await service.piece('lst-1', 'owner-1', 'up-1', 1, Buffer.alloc(1_000_000));
  assert.equal((calls.appendPiece[0] as unknown[])[1], VIDEO_PIECE_BYTES);

  await assert.rejects(
    () => service.piece('lst-1', 'owner-1', 'up-1', 1, Buffer.alloc(VIDEO_PIECE_BYTES)),
    /runs past the end/,
  );
});

test('finishes only once every byte has arrived, replacing the old video', async () => {
  const early = build({ arrived: 4_000_000 });
  await assert.rejects(() => early.service.complete('lst-1', 'owner-1', 'up-1'), /has not arrived yet/);

  const { service, calls } = build();
  const video = await service.complete('lst-1', 'owner-1', 'up-1');
  assert.deepEqual(video, { id: 'up-1', url: '/v1/listings/videos/up-1', contentType: 'video/mp4' });
  assert.deepEqual(calls.remove, ['listings/old.mp4']);
});

test('an upload for another listing is not found', async () => {
  const { service } = build({ upload: { listingId: 'lst-2' } });
  await assert.rejects(() => service.complete('lst-1', 'owner-1', 'up-1'), /Start again/);
});

test('a voice-over takes audio only, up to 10MB, and is kept as its own kind', async () => {
  const { service, calls } = build({ isVoiceOver: true });
  await assert.rejects(
    () => service.start('lst-1', 'owner-1', { contentType: 'video/mp4', sizeBytes: 1000 }),
    /MP3, M4A or WebM audio/,
  );
  await assert.rejects(
    () => service.start('lst-1', 'owner-1', { contentType: 'audio/mpeg', sizeBytes: 11 * 1024 * 1024 }),
    /up to 10MB/,
  );
  await service.start('lst-1', 'owner-1', { contentType: 'audio/webm', sizeBytes: 1000 });
  assert.equal((calls.startVideo[0] as unknown[])[2], 'voice_over');
});

test('a finished voice-over is served from its own path', async () => {
  const { service, calls } = build({ isVoiceOver: true, arrived: 5_000_000 });
  const done = await service.complete('lst-1', 'owner-1', 'up-1');
  assert.equal(done.url, '/v1/listings/voice-overs/up-1');
  assert.equal((calls.finishVideo[0] as unknown[])[4], 'voice_over');
});

const MANY_BOXES = Buffer.concat([
  Buffer.from('\0\0\0\x18ftypisom0000isom0000', 'latin1'),
  ...Array<Buffer>(600).fill(Buffer.from('\0\0\0\x08free', 'latin1')),
]);

const CONTENT_CASES: Array<{ contentType: string; bytes: Buffer; isReal: boolean; refusal?: { code: string } }> = [
  { contentType: 'video/mp4', bytes: MANY_BOXES, isReal: false, refusal: { code: 'MEDIA_UNREADABLE' } },
  { contentType: 'video/mp4', bytes: Buffer.alloc(16, 0x01), isReal: false },
  { contentType: 'audio/mpeg', bytes: Buffer.alloc(16, 0x01), isReal: false },
  { contentType: 'video/mp4', bytes: Buffer.from('\0\0\0\x18ftypisom0000', 'latin1'), isReal: true },
  { contentType: 'audio/mpeg', bytes: Buffer.from('ID3\x04rest of a tag', 'latin1'), isReal: true },
];

for (const { contentType, bytes, isReal, refusal } of CONTENT_CASES) {
  test(`${isReal ? 'a real' : refusal ? 'an unreadable' : 'a fake'} ${contentType} is ${isReal ? 'kept' : 'refused and cleaned up'}`, async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'listing-media-'));
    try {
      const storage = new StorageService(root);
      const storageKey = await storage.startPieces(contentType);
      await storage.appendPiece(storageKey, 0, bytes);
      const finished: unknown[] = [];
      const discarded: string[] = [];
      const repository = {
        findVideo: async () => null,
        findListingOwner: async () => ({ postedByUserId: 'owner-1', status: 'published' }),
        findVideoUpload: async () => ({ listingId: 'lst-1', storageKey, contentType, sizeBytes: bytes.length }),
        finishVideo: async (...args: unknown[]) => {
          finished.push(args);
          return [];
        },
        discardVideoUpload: async (id: string) => {
          discarded.push(id);
        },
      };
      const media = contentType.startsWith('audio/') ? LISTING_VOICE_OVER : undefined;
      const service = new ListingVideoService(repository as never, storage, media);
      const completing = service.complete('lst-1', 'owner-1', 'up-1');

      if (isReal) {
        await completing;
        assert.equal(finished.length, 1);
        assert.deepEqual(discarded, []);
        assert.equal((await readdir(path.join(root, 'listings'))).length, 1);
      } else {
        await assert.rejects(completing, refusal ?? { code: 'FILE_TYPE_NOT_ALLOWED', message: (media?.typeProblem ?? 'Send the video as MP4 or WebM.') });
        assert.deepEqual(finished, []);
        assert.deepEqual(discarded, ['up-1']);
        assert.deepEqual((await readdir(root, { recursive: true })).sort(), ['uploads']);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}

test('a finished video on disk is served without the place it was filmed', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'listing-media-'));
  try {
    const storage = new StorageService(root);
    const gps = Buffer.from('+12.9716+077.5946/', 'latin1');
    const xyz = Buffer.concat([Buffer.from([0, 0, 0, 8 + gps.length]), Buffer.from('\xa9xyz', 'latin1'), gps]);
    const udta = Buffer.concat([Buffer.from([0, 0, 0, 8 + xyz.length]), Buffer.from('udta', 'latin1'), xyz]);
    const moov = Buffer.concat([Buffer.from([0, 0, 0, 8 + udta.length]), Buffer.from('moov', 'latin1'), udta]);
    const video = Buffer.concat([Buffer.from('\0\0\0\x10ftypisomisom', 'latin1'), moov, Buffer.from('\0\0\0\x0cmdat\x01\x02\x03\x04', 'latin1')]);
    const storageKey = await storage.startPieces('video/mp4');
    await storage.appendPiece(storageKey, 0, video);
    let servedKey = '';
    const repository = {
      findVideo: async () => null,
      findListingOwner: async () => ({ postedByUserId: 'owner-1', status: 'published' }),
      findVideoUpload: async () => ({ listingId: 'lst-1', storageKey, contentType: 'video/mp4', sizeBytes: video.length }),
      finishVideo: async (_id: string, _listing: string, key: string) => {
        servedKey = key;
        return [];
      },
    };

    await new ListingVideoService(repository as never, storage).complete('lst-1', 'owner-1', 'up-1');

    const served = await readFile(path.join(root, servedKey));
    assert.equal(served.length, video.length);
    assert.equal(served.includes(gps), false);
    assert.deepEqual(served.subarray(served.length - 12), video.subarray(video.length - 12));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('a piece that lands after its upload was deleted is removed, not left behind', async () => {
  const { service, calls } = build({ isGoneAfterPiece: true });

  await assert.rejects(() => service.piece('lst-1', 'owner-1', 'up-1', 0, Buffer.alloc(1000)), /Start again/);

  assert.equal(calls.appendPiece.length, 1);
  assert.deepEqual(calls.remove, ['uploads/a.mp4']);
});

test('one finished upload is joined at a time, and the next waits its turn', async () => {
  const { service, calls } = build();
  let finishedWhenFirstAnswered = 0;

  const first = service.complete('lst-1', 'owner-1', 'up-1').then(() => {
    finishedWhenFirstAnswered = calls.finishVideo!.length;
  });
  await Promise.all([first, service.complete('lst-1', 'owner-1', 'up-2')]);

  assert.equal(finishedWhenFirstAnswered, 1);
  assert.equal(calls.finishVideo!.length, 2);
});

test('a finish waits its turn however many are ahead of it', async () => {
  const { service } = build({ arrived: 5_000_000 });
  const results = await Promise.allSettled(
    Array.from({ length: 12 }, (_, i) => service.complete('lst-1', 'owner-1', `up-${i}`)),
  );
  assert.deepEqual(results.filter((result) => result.status === 'rejected'), []);
});
