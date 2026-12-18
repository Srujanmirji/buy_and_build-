import assert from 'node:assert/strict';
import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import sharp from 'sharp';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { StorageService } from '../../../platform/storage/storage.service.js';
import { ListingDocumentsRepository } from '../documents/listing-documents.repository.js';
import { ListingDocumentsService } from '../documents/listing-documents.service.js';
import { EstateRepository } from '../listings/listings.repository.js';
import { MAX_MEDIA_BYTES_PER_ACCOUNT } from '../listings/media-quota.js';
import { ListingPhotosService } from './listing-photos.service.js';
import { ABANDONED_UPLOAD_AGE_MS, LISTING_VOICE_OVER, ListingVideoService, sweepAbandonedUploads } from './listing-video.service.js';

/**
 * The per-account media quota and the abandoned-upload sweeper, against real
 * migrations, a real Postgres and a real disk.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');
const track = closeAfterEach();

/** A small real JPEG: the photo path refuses images it cannot decode. */
const JPEG = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#7a9' } }).jpeg().toBuffer();
const PDF = Buffer.from('%PDF-1.4\n%%EOF\n', 'latin1');

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const user = async (phone: string) =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [phone])).rows[0]!.id;
  const owner = await user('+919800000031');
  const other = await user('+919800000032');

  const root = await mkdtemp(join(tmpdir(), 'bnb-quota-'));
  const storage = new StorageService(root);
  const repository = new EstateRepository(db as never);
  const listingOf = (postedByUserId: string) =>
    repository.create({
      title: '2 BHK near Vidyanagar',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 45_00_000_00,
      postedByUserId,
    });
  const listing = await listingOf(owner);
  const otherListing = await listingOf(other);
  // A second listing of the owner's: the quota is per account, not per listing.
  const secondListing = await listingOf(owner);

  /** Fills the owner's quota to within `room` bytes, through an earlier finished video. */
  const fillTo = async (room: number) =>
    pg.query(
      `insert into estate.listing_media (listing_id, kind, url, storage_key, content_type, size_bytes)
       values ($1, 'video', '/v1/listings/videos/x', null, 'video/mp4', $2)`,
      [secondListing.id, MAX_MEDIA_BYTES_PER_ACCOUNT - room],
    );

  const files = async (folder: string) => (await readdir(join(root, folder)).catch(() => [])).length;

  return {
    pg,
    repository,
    storage,
    owner,
    other,
    listing,
    otherListing,
    fillTo,
    files,
    photos: new ListingPhotosService(repository, storage),
    videos: new ListingVideoService(repository, storage),
    voiceOvers: new ListingVideoService(repository, storage, LISTING_VOICE_OVER),
    documents: new ListingDocumentsService(new ListingDocumentsRepository(db as never), repository, storage),
  };
}

async function refusedForQuota(promise: Promise<unknown>) {
  await assert.rejects(promise, (error: { statusCode?: number; code?: string }) => {
    assert.equal(error.statusCode, 409);
    assert.equal(error.code, 'STORAGE_QUOTA_EXCEEDED');
    return true;
  });
}

test('an account at its media quota cannot add a photo, video, voice-over or document, and nothing is left on disk', async () => {
  const { owner, listing, fillTo, files, photos, videos, voiceOvers, documents } = await setup();
  await fillTo(10);

  await refusedForQuota(photos.add(listing.id, owner, JPEG, 'image/jpeg'));
  await refusedForQuota(videos.start(listing.id, owner, { contentType: 'video/mp4', sizeBytes: 1_000 }));
  await refusedForQuota(voiceOvers.start(listing.id, owner, { contentType: 'audio/mpeg', sizeBytes: 1_000 }));
  await refusedForQuota(documents.save(listing.id, owner, 'ownership_proof', PDF, 'application/pdf', 'deed.pdf'));

  assert.equal(await files('listings'), 0);
  assert.equal(await files('uploads'), 0);
});

test('the quota is per account and frees up when media goes', async () => {
  const { pg, owner, other, listing, otherListing, fillTo, photos, videos } = await setup();
  await fillTo(10);

  // Someone else is not held to this account's use.
  await photos.add(otherListing.id, other, JPEG, 'image/jpeg');

  // Once the big video goes, there is room again.
  await pg.query(`delete from estate.listing_media where url = '/v1/listings/videos/x'`);
  const upload = await videos.start(listing.id, owner, { contentType: 'video/mp4', sizeBytes: 1_000 });
  assert.ok(upload.uploadId);
});

test('a pending upload holds its declared size against the quota', async () => {
  const { owner, listing, fillTo, videos, voiceOvers } = await setup();
  await fillTo(1_500);

  await videos.start(listing.id, owner, { contentType: 'video/mp4', sizeBytes: 1_000 });
  await refusedForQuota(voiceOvers.start(listing.id, owner, { contentType: 'audio/mpeg', sizeBytes: 1_000 }));
  // Restarting the same video replaces the pending one rather than counting it twice.
  await videos.start(listing.id, owner, { contentType: 'video/mp4', sizeBytes: 1_000 });
});

test('a replaced document does not count against its replacement', async () => {
  const { owner, listing, fillTo, documents } = await setup();
  await documents.save(listing.id, owner, 'ownership_proof', PDF, 'application/pdf', 'deed.pdf');
  await fillTo(PDF.length);

  await documents.save(listing.id, owner, 'ownership_proof', PDF, 'application/pdf', 'deed-2.pdf');
});

test('a video being replaced does not count against its replacement', async () => {
  const { pg, owner, listing, fillTo, videos } = await setup();
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, storage_key, content_type, size_bytes)
     values ($1, 'video', '/v1/listings/videos/live', null, 'video/mp4', 1000)`,
    [listing.id],
  );
  await fillTo(1_000);

  // finishVideo drops the live video, so a same-size replacement fits.
  const upload = await videos.start(listing.id, owner, { contentType: 'video/mp4', sizeBytes: 1_000 });
  assert.ok(upload.uploadId);
});

test('media an admin removed does not count: the owner cannot delete it', async () => {
  const { pg, owner, listing, fillTo, photos } = await setup();
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, storage_key, content_type, size_bytes, removed_at, removed_reason)
     values ($1, 'video', '/v1/listings/videos/removed', null, 'video/mp4', 1000, now(), 'Not this property')`,
    [listing.id],
  );
  await fillTo(1_000);

  await photos.add(listing.id, owner, JPEG, 'image/jpeg');
});

test('the sweeper deletes abandoned uploads and their pieces, and nothing else', async () => {
  const { pg, repository, storage, owner, listing, otherListing, files, videos, voiceOvers } = await setup();

  // A finished video stays.
  await videos.start(listing.id, owner, { contentType: 'video/mp4', sizeBytes: 4 });
  const finished = (await pg.query<{ id: string; storage_key: string }>(
    `select id, storage_key from estate.listing_media where url = ''`,
  )).rows[0]!;
  await storage.appendPiece(finished.storage_key, 0, Buffer.from('\0\0\0\x18', 'latin1'));
  await pg.query(`update estate.listing_media set url = '/v1/listings/videos/done' where id = $1`, [finished.id]);

  // An old pending voice-over goes; a fresh pending one on another listing stays.
  const old = await voiceOvers.start(listing.id, owner, { contentType: 'audio/mpeg', sizeBytes: 1_000 });
  await pg.query(`update estate.listing_media set created_at = now() - interval '25 hours' where id = $1`, [old.uploadId]);
  const fresh = await repository.startVideo(
    otherListing.id,
    { storageKey: await storage.startPieces('video/mp4'), contentType: 'video/mp4', sizeBytes: 1_000 },
    'video',
    owner,
  );
  assert.equal(await files('uploads'), 3);

  const result = await sweepAbandonedUploads(repository, storage, new Date(Date.now() + 60_000));
  assert.deepEqual(result, { swept: 1, failures: [] });

  const left = (await pg.query<{ id: string }>(`select id from estate.listing_media order by created_at`)).rows.map((row) => row.id);
  assert.deepEqual(new Set(left), new Set([finished.id, fresh.id]));
  assert.equal(await files('uploads'), 2);

  // Idempotent: a second run finds nothing more.
  assert.deepEqual(await sweepAbandonedUploads(repository, storage), { swept: 0, failures: [] });
  assert.ok(ABANDONED_UPLOAD_AGE_MS >= 60_000);
});

test('finishing an upload the sweeper already removed leaves the live video alone', async () => {
  const { pg, repository, owner, listing } = await setup();
  await pg.query(
    `insert into estate.listing_media (listing_id, kind, url, storage_key, content_type, size_bytes)
     values ($1, 'video', '/v1/listings/videos/live', 'listings/live.mp4', 'video/mp4', 10)`,
    [listing.id],
  );
  const upload = await repository.startVideo(
    listing.id,
    { storageKey: 'uploads/gone.mp4', contentType: 'video/mp4', sizeBytes: 12 },
    'video',
    owner,
  );
  assert.ok(upload.id);
  // The sweeper takes it between the owner's "complete" reading it and finishing it.
  await pg.query(`delete from estate.listing_media where id = $1`, [upload.id]);

  const old = await repository.finishVideo(upload.id, listing.id, 'listings/new.mp4', '/v1/listings/videos/new', 'video');

  assert.equal(old, null);
  const live = (await pg.query(`select id from estate.listing_media where url = '/v1/listings/videos/live'`)).rows;
  assert.equal(live.length, 1);
});
