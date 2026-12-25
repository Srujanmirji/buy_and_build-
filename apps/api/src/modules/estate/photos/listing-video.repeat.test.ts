import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { StorageService } from '../../../platform/storage/storage.service.js';
import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
import {
  LISTING_VIDEO,
  LISTING_VOICE_OVER,
  ListingVideoService,
  type StreamedMedia,
} from './listing-video.service.js';

/** A finish whose answer was lost on a weak connection is asked again. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const CASES: { media: StreamedMedia; contentType: string; bytes: Buffer }[] = [
  {
    media: LISTING_VIDEO,
    contentType: 'video/mp4',
    bytes: Buffer.from('\0\0\0\x18ftypisom0000', 'latin1'),
  },
  {
    media: LISTING_VOICE_OVER,
    contentType: 'audio/mpeg',
    bytes: Buffer.from('ID3\x04rest of a tag', 'latin1'),
  },
];

async function setup(t: test.TestContext, { media, contentType, bytes }: (typeof CASES)[number]) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const root = await mkdtemp(join(tmpdir(), 'listing-media-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  const owner = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000901') returning id`,
    )
  ).rows[0]!.id;
  const repository = new EstateRepository(db as never);
  const listing = await new EstateService(repository).submit(
    {
      title: 'Flat',
      purpose: 'rent',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      monthlyRentPaise: 15_000_00,
    } as never,
    owner,
  );
  const videos = new ListingVideoService(repository, new StorageService(root), media);
  const { uploadId } = await videos.start(listing.id, owner, {
    contentType,
    sizeBytes: bytes.length,
  });
  await videos.piece(listing.id, owner, uploadId, 0, bytes);
  const finish = (userId = owner) => videos.complete(listing.id, userId, uploadId);
  const served = async () => buffer((await videos.file(uploadId, null)).stream);
  /** As another process of the API: its own service and storage client, the same files and rows. */
  const elsewhere = (overrides: Partial<EstateRepository> = {}) =>
    new ListingVideoService(
      Object.assign(new EstateRepository(db as never), overrides),
      new StorageService(root),
      media,
    );
  return { elsewhere, repository, uploadId, videos, finish, served, root, owner, listing };
}

for (const sample of CASES) {
  const { kind } = sample.media;

  test(`finishing a ${kind} twice answers the same, and keeps the file`, async (t) => {
    const { finish, served, root } = await setup(t, sample);

    const first = await finish();
    // Not the bytes sent: finishing strips where the file was recorded.
    const stored = await served();
    assert.equal(stored.length, sample.bytes.length);

    assert.deepEqual(await finish(), first);
    assert.deepEqual(await served(), stored);
    assert.equal((await readdir(join(root, 'listings'))).length, 1);
  });

  test(`finishing a ${kind} in two processes at once answers both the same`, async (t) => {
    const x = await setup(t, sample);
    let letCommit = () => {};
    const heldUp = new Promise<void>((resolve) => (letCommit = resolve));
    let reachedCommit = () => {};
    const atCommit = new Promise<void>((resolve) => (reachedCommit = resolve));
    const slow = x.elsewhere({
      finishVideo: async (...args) => {
        reachedCommit();
        await heldUp;
        return x.repository.finishVideo(...args);
      },
    });

    const first = slow.complete(x.listing.id, x.owner, x.uploadId);
    await atCommit;
    // The first has joined the file and not yet said so in the database.
    const second = await x.elsewhere().complete(x.listing.id, x.owner, x.uploadId);
    letCommit();

    assert.deepEqual(await first, second);
    assert.equal((await x.served()).length, sample.bytes.length);
    assert.equal((await readdir(join(x.root, 'listings'))).length, 1);
    assert.deepEqual(await readdir(join(x.root, 'uploads')), []);
  });

  test(`a ${kind} finished elsewhere part-way through this finish is still an answer`, async (t) => {
    const x = await setup(t, sample);
    let done: unknown;
    // Another process finishes, and deletes the pieces, just after this one has read the row.
    const late = x.elsewhere({
      findVideoUpload: async (...args) => {
        const upload = await x.repository.findVideoUpload(...args);
        done ??= await x.finish();
        return upload;
      },
    });

    assert.deepEqual(await late.complete(x.listing.id, x.owner, x.uploadId), done);
    assert.equal((await x.served()).length, sample.bytes.length);
  });

  test(`a ${kind} whose finish failed at the last step can be finished again`, async (t) => {
    const x = await setup(t, sample);
    const failing = x.elsewhere({
      finishVideo: async () => {
        throw new Error('the database hung up');
      },
    });

    await assert.rejects(failing.complete(x.listing.id, x.owner, x.uploadId), /hung up/);
    assert.equal((await x.finish()).id, x.uploadId);
    assert.equal(
      (await readdir(join(x.root, 'listings'))).length,
      1,
      'the failed try left its copy',
    );
  });

  test(`a ${kind} saved just before the connection broke keeps its file`, async (t) => {
    const x = await setup(t, sample);
    const broken = x.elsewhere({
      finishVideo: async (...args) => {
        await x.repository.finishVideo(...args);
        throw new Error('the connection broke');
      },
    });

    assert.equal((await broken.complete(x.listing.id, x.owner, x.uploadId)).id, x.uploadId);
    assert.equal((await x.served()).length, sample.bytes.length);
  });

  test(`finishing a ${kind} again while the first finish is running does no harm`, async (t) => {
    const { finish, served } = await setup(t, sample);

    const [first, second] = await Promise.all([finish(), finish()]);

    assert.deepEqual(second, first);
    assert.equal((await served()).length, sample.bytes.length);
  });
}

test('someone else asking to finish a finished video is told nothing', async (t) => {
  const { finish } = await setup(t, CASES[0]!);
  await finish();

  await assert.rejects(finish('00000000-0000-4000-8000-000000000000'), {
    code: 'LISTING_NOT_FOUND',
  });
});
