import assert from 'node:assert/strict';
import { test } from 'node:test';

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
  options: { owner?: string; status?: string; arrived?: number; upload?: { listingId: string } | null; isVoiceOver?: boolean } = {},
) {
  const calls: Record<string, unknown[]> = { appendPiece: [], startVideo: [], finishVideo: [], remove: [] };
  const repository = {
    async findListingOwner() {
      return { postedByUserId: options.owner ?? 'owner-1', status: options.status ?? 'published' };
    },
    async startVideo(...args: unknown[]) {
      calls.startVideo.push(args);
      return { id: 'up-1', staleKeys: ['uploads/old.mp4'] };
    },
    async findVideoUpload() {
      return options.upload === null
        ? null
        : { listingId: options.upload?.listingId ?? 'lst-1', storageKey: 'uploads/a.mp4', contentType: 'video/mp4', sizeBytes: 5_000_000 };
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
