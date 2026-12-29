import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import sharp from 'sharp';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { PHOTO_WIDTHS } from '../../../platform/storage/photo-sizes.js';
import { StorageService } from '../../../platform/storage/storage.service.js';
import { claimedPng } from '../../../test-support/claimed-png.js';
import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { ListingPhotosService, MAX_FLOOR_PLANS, MAX_PHOTOS } from './listing-photos.service.js';
import { LISTING_VOICE_OVER, ListingVideoService } from './listing-video.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Listing photos against real migrations, a real Postgres and a real disk.
 * The interesting failures here — two covers, a 21st photo, a file left behind
 * by a refused upload — only exist where the database and the disk meet.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const GPS = Buffer.from('GPS 15.4589N 75.0078E', 'latin1');

const SMALL_JPEG = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#7a9' } }).jpeg().toBuffer();

/** Every file one photo leaves on disk: the original and a copy per width. */
const FILES_PER_PHOTO = 1 + PHOTO_WIDTHS.length;

/** A small, real JPEG whose EXIF carries a location. */
function phonePhoto(): Buffer {
  const exif = Buffer.concat([Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\0', 'latin1'), GPS]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 0]), exif]);
  app1.writeUInt16BE(exif.length + 2, 2);
  return Buffer.concat([SMALL_JPEG.subarray(0, 2), app1, SMALL_JPEG.subarray(2)]);
}

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const user = async (phone: string, admin = false) =>
    (await pg.query<{ id: string }>(
      admin
        ? `insert into identity.users (phone, role) values ($1, 'admin') returning id`
        : `insert into identity.users (phone) values ($1) returning id`,
      [phone],
    )).rows[0]!.id;

  const owner = await user('+919800000021');
  const stranger = await user('+919800000022');
  const admin = await user('+919800000023', true);

  const root = await mkdtemp(join(tmpdir(), 'bnb-photos-'));
  const storage = new StorageService(root);
  const repository = new EstateRepository(db as never);
  const listing = await repository.create({
    title: '2 BHK near Vidyanagar',
    purpose: 'sale',
    propertyType: 'apartment',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    relationship: 'owner',
    salePricePaise: 45_00_000_00,
    postedByUserId: owner,
  });

  return {
    pg,
    repository,
    listing,
    owner,
    stranger,
    admin,
    photos: new ListingPhotosService(repository, storage),
    storage,
    filesOnDisk: async () => (await readdir(join(root, 'listings')).catch(() => [])).length,
    readStored: async (id: string) => {
      const { stream } = await new ListingPhotosService(repository, new StorageService(root)).file(id, {
        id: owner,
        staffRoles: [],
      });
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(chunk as Buffer);
      return Buffer.concat(chunks);
    },
    root,
  };
}

test('the first photo is the cover, and what is stored has no location in it', async () => {
  const { photos, listing, owner, readStored } = await setup();

  const first = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const second = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  assert.equal(first.isCover, true);
  assert.equal(second.isCover, false);
  assert.equal(first.url, `/v1/listings/photos/${first.id}`);
  assert.equal((await readStored(first.id)).includes(GPS), false);
});

test('every change to photos and videos drops the cached public page', async () => {
  const { repository, listing, owner, storage } = await setup();
  const dropped: string[] = [];
  const forget = async (code: string) => void dropped.push(code);
  const photos = new ListingPhotosService(repository, storage, forget);
  const videos = new ListingVideoService(repository, storage, LISTING_VOICE_OVER, forget);
  const bytes = Buffer.from('ID3\x04rest of a tag', 'latin1');

  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  await photos.update(listing.id, photo.id, owner, { tag: null });
  await photos.remove(listing.id, photo.id, owner);
  const { uploadId } = await videos.start(listing.id, owner, { contentType: 'audio/mpeg', sizeBytes: bytes.length });
  await videos.piece(listing.id, owner, uploadId, 0, bytes);
  await videos.complete(listing.id, owner, uploadId);
  await videos.remove(listing.id, owner);

  assert.deepEqual(dropped, Array.from({ length: 5 }, () => listing.listingCode));
});

test("someone else's listing is not found, for every photo action", async () => {
  const { photos, listing, owner, stranger } = await setup();
  const mine = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  const notFound = { code: 'LISTING_NOT_FOUND' };
  await assert.rejects(photos.list(listing.id, stranger), notFound);
  await assert.rejects(photos.add(listing.id, stranger, phonePhoto(), 'image/jpeg'), notFound);
  await assert.rejects(photos.update(listing.id, mine.id, stranger, { isCover: true }), notFound);
  await assert.rejects(photos.remove(listing.id, mine.id, stranger), notFound);
});

test('the photo after the limit is refused before it is read or stored', async () => {
  const { photos, listing, owner, filesOnDisk, storage } = await setup();

  for (let index = 0; index < MAX_PHOTOS; index += 1) {
    await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  }
  let saves = 0;
  const save = storage.save.bind(storage);
  storage.save = async (...args) => {
    saves += 1;
    return save(...args);
  };

  // Even one too large to decode: the full listing is the answer, and it costs nothing.
  for (const [bytes, type] of [[phonePhoto(), 'image/jpeg'], [claimedPng(20_000, 20_000), 'image/png']] as const) {
    await assert.rejects(photos.add(listing.id, owner, bytes, type), {
      code: 'TOO_MANY_PHOTOS',
    });
  }
  assert.equal(saves, 0);
  assert.equal(await filesOnDisk(), MAX_PHOTOS * FILES_PER_PHOTO);
});

test('a photo too large to decode safely is refused, and nothing is kept', async () => {
  const { photos, listing, owner, filesOnDisk } = await setup();

  // 20000x20000 in under a kilobyte: a decompression bomb, for this server and a buyer's phone.
  await assert.rejects(photos.add(listing.id, owner, claimedPng(20_000, 20_000), 'image/png'), {
    code: 'PHOTO_TOO_LARGE',
  });
  assert.equal(await filesOnDisk(), 0);
  assert.deepEqual(await photos.list(listing.id, owner), []);
});

test('uploads arriving together still leave exactly one cover', async () => {
  const { photos, listing, owner } = await setup();

  await Promise.all(
    Array.from({ length: 4 }, () => photos.add(listing.id, owner, phonePhoto(), 'image/jpeg')),
  );

  const listed = await photos.list(listing.id, owner);
  assert.equal(listed.length, 4);
  assert.equal(listed.filter((photo) => photo.isCover).length, 1);
});

test('choosing a cover moves it; removing the cover hands it to the next photo', async () => {
  const { photos, listing, owner, filesOnDisk } = await setup();
  const first = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const second = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const third = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  const afterChoice = await photos.update(listing.id, third.id, owner, { isCover: true });
  assert.deepEqual(
    afterChoice.map((photo) => [photo.id, photo.isCover]),
    [[third.id, true], [first.id, false], [second.id, false]],
  );

  await photos.remove(listing.id, third.id, owner);

  const afterRemoval = await photos.list(listing.id, owner);
  assert.deepEqual(
    afterRemoval.map((photo) => [photo.id, photo.isCover]),
    [[first.id, true], [second.id, false]],
  );
  assert.equal(await filesOnDisk(), 2 * FILES_PER_PHOTO);
});

test("a photo from another listing cannot be made this listing's cover", async () => {
  const { photos, repository, listing, owner } = await setup();
  const other = await repository.create({
    title: 'Plot on Gokul Road',
    purpose: 'sale',
    propertyType: 'plot',
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    state: 'Karnataka',
    relationship: 'owner',
    salePricePaise: 30_00_000_00,
    postedByUserId: owner,
  });
  const elsewhere = await photos.add(other.id, owner, phonePhoto(), 'image/jpeg');

  await assert.rejects(photos.update(listing.id, elsewhere.id, owner, { isCover: true }), { code: 'PHOTO_NOT_FOUND' });
  await assert.rejects(photos.remove(listing.id, elsewhere.id, owner), { code: 'PHOTO_NOT_FOUND' });
});

test('photos of a hidden listing are served to its owner and admins only', async () => {
  const { pg, photos, listing, owner, stranger, admin } = await setup();
  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  // Published: anyone, signed in or not.
  await photos.file(photo.id, null);

  await pg.query(`update estate.listings set status = 'paused' where id = $1`, [listing.id]);

  await assert.rejects(photos.file(photo.id, null), { code: 'PHOTO_NOT_FOUND' });
  await assert.rejects(photos.file(photo.id, { id: stranger, staffRoles: [] }), {
    code: 'PHOTO_NOT_FOUND',
  });
  await photos.file(photo.id, { id: owner, staffRoles: [] });
  await photos.file(photo.id, { id: admin, staffRoles: ['head_admin'] });
});

// A sold or rented listing keeps its public page, so its photos stay public too.
test('photos of a sold or rented listing are still served to anyone', async () => {
  const { pg, photos, listing, owner } = await setup();
  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  await pg.query(`update estate.listings set status = 'unavailable' where id = $1`, [listing.id]);

  await photos.file(photo.id, null);
});

test('a taken-down listing takes no more photos', async () => {
  const { pg, photos, listing, owner, filesOnDisk } = await setup();
  await pg.query(`update estate.listings set status = 'rejected' where id = $1`, [listing.id]);

  await assert.rejects(photos.add(listing.id, owner, phonePhoto(), 'image/jpeg'), {
    code: 'LISTING_LOCKED',
  });
  assert.equal(await filesOnDisk(), 0);
});

test('a file that is not really a photo is refused before anything is stored', async () => {
  const { photos, listing, owner, filesOnDisk } = await setup();

  await assert.rejects(
    photos.add(listing.id, owner, Buffer.from('<svg onload="alert(1)"/>'), 'image/jpeg'),
    { code: 'IMAGE_UNREADABLE' },
  );
  assert.equal(await filesOnDisk(), 0);
});

test('a photo that passes the metadata check but cannot be decoded is refused, not kept', async () => {
  const { photos, listing, owner, filesOnDisk } = await setup();
  // Well-formed segments around no real image: it would be served whole, as a broken picture.
  const hollow = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0]),
    Buffer.from([0x11, 0x22, 0xff, 0xd9]),
  ]);

  await assert.rejects(photos.add(listing.id, owner, hollow, 'image/jpeg'), { code: 'PHOTO_UNREADABLE' });
  assert.equal(await filesOnDisk(), 0);
});

test('the public listing page carries every photo, cover first', async () => {
  const { photos, repository, listing, owner } = await setup();
  const first = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const second = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  await photos.update(listing.id, second.id, owner, { isCover: true });

  const page = await new EstateService(repository).findPublic(listing.listingCode);

  assert.equal(page.coverImageUrl, second.url);
  assert.deepEqual(page.photos?.map((photo) => photo.id), [second.id, first.id]);
});

test('the stored bytes are exactly what the stripper produced', async () => {
  // Guards the order of operations: strip, then store. Storing first would
  // write the GPS to disk even if the served copy were clean.
  const { photos, listing, owner, root } = await setup();
  await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  const name = (await readdir(join(root, 'listings'))).find((file) => !/\.w\d+\.webp$/.test(file));
  const onDisk = await readFile(join(root, 'listings', name!));

  assert.equal(onDisk.includes(GPS), false);
});

const realPhoto = () =>
  sharp({ create: { width: 2400, height: 1600, channels: 3, background: '#88a' } }).jpeg().toBuffer();

async function readAll(file: { stream: AsyncIterable<unknown> }) {
  const chunks: Buffer[] = [];
  for await (const chunk of file.stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

test('a photo is served at a smaller width as WebP, and its copies go with it', async () => {
  const { photos, listing, owner, root } = await setup();
  const added = await photos.add(listing.id, owner, await realPhoto(), 'image/jpeg');

  const small = await photos.file(added.id, null, 480);
  assert.equal(small.contentType, 'image/webp');
  assert.equal(small.isSized, true);
  assert.equal((await sharp(await readAll(small)).metadata()).width, 480);

  const original = await photos.file(added.id, null);
  assert.equal(original.contentType, 'image/jpeg');
  assert.equal(original.isSized, false);

  await photos.remove(listing.id, added.id, owner);
  assert.deepEqual(await readdir(join(root, 'listings')), []);
});

test('a photo with no copies yet is served whole when a width is asked for', async () => {
  const { photos, listing, owner, root } = await setup();
  const added = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  // As photos stored before copies existed have none.
  for (const file of await readdir(join(root, 'listings'))) {
    if (/\.w\d+\.webp$/.test(file)) await rm(join(root, 'listings', file));
  }

  const served = await photos.file(added.id, null, 1600);
  assert.equal(served.contentType, 'image/jpeg');
  assert.equal(served.isSized, false);
});

/** Marks the listing reviewed, as approving it in the moderation queue does. */
async function approve(pg: PGlite, listingId: string) {
  await pg.query(`update estate.listings set reviewed_at = now() where id = $1`, [listingId]);
}

async function reviewedAt(pg: PGlite, listingId: string) {
  return (await pg.query<{ reviewed_at: Date | null }>(
    `select reviewed_at from estate.listings where id = $1`,
    [listingId],
  )).rows[0]!.reviewed_at;
}

test('a photo added after review puts the listing back in the review queue', async () => {
  // A reviewer approved the photos they saw. One added afterwards has not been
  // looked at, so the listing goes back in the queue, as an edit to its text does.
  const { pg, photos, repository, listing, owner } = await setup();
  await approve(pg, listing.id);
  assert.equal(await repository.findAwaitingReview(listing.id), null);

  await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  assert.equal(await reviewedAt(pg, listing.id), null);
  assert.notEqual(await repository.findAwaitingReview(listing.id), null);
});

test('a video or voice-over finished after review puts the listing back in the queue', async () => {
  for (const kind of ['video', 'voice_over'] as const) {
    const { pg, repository, listing, owner } = await setup();
    await approve(pg, listing.id);

    const upload = await repository.startVideo(
      listing.id,
      { storageKey: `uploads/${kind}.part`, contentType: kind === 'video' ? 'video/mp4' : 'audio/mpeg', sizeBytes: 1_000 },
      kind,
      owner,
    );
    assert.ok(upload.id);
    // Half an upload shows nothing to buyers, so nothing new needs reviewing yet.
    assert.notEqual(await reviewedAt(pg, listing.id), null, kind);

    await repository.finishVideo(upload.id, listing.id, `listings/${kind}.bin`, `/media/${kind}`, kind);

    assert.equal(await reviewedAt(pg, listing.id), null, kind);
    assert.notEqual(await repository.findAwaitingReview(listing.id), null, kind);
  }
});

test('choosing a cover or removing a photo shows nothing new, so review stands', async () => {
  const { pg, photos, listing, owner } = await setup();
  const first = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const second = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  await approve(pg, listing.id);

  await photos.update(listing.id, second.id, owner, { isCover: true });
  await photos.remove(listing.id, first.id, owner);

  assert.notEqual(await reviewedAt(pg, listing.id), null);
});

// ── PR 5b: floor plans, tags and admin removal ──────────────────────────────

/** An EstateService that writes real notifications and keeps the audit entries it is given. */
function moderation(repository: EstateRepository) {
  const audited: unknown[] = [];
  const service = new EstateService(
    repository,
    { record: async (entry: unknown) => void audited.push(entry) } as never,
    new NotificationsService(new NotificationsRepository()),
  );
  return { service, audited };
}

test('a floor plan is never the cover, takes no tag, and has a cap of its own', async () => {
  const { photos, listing, owner } = await setup();

  const plan = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'floor_plan', tag: null });
  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'photo', tag: 'kitchen' });

  assert.equal(plan.isCover, false);
  assert.equal(plan.kind, 'floor_plan');
  assert.equal(photo.isCover, true, 'the first photo is the cover even after a floor plan');
  assert.equal(photo.tag, 'kitchen');

  await assert.rejects(photos.update(listing.id, plan.id, owner, { isCover: true }), { code: 'FLOOR_PLAN_NOT_COVER' });
  await assert.rejects(photos.update(listing.id, plan.id, owner, { tag: 'bedroom' }), { code: 'TAG_NOT_ALLOWED' });
  await assert.rejects(
    photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'floor_plan', tag: 'bedroom' }),
    { code: 'TAG_NOT_ALLOWED' },
  );

  for (let index = 1; index < MAX_FLOOR_PLANS; index += 1) {
    await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'floor_plan', tag: null });
  }
  await assert.rejects(
    photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'floor_plan', tag: null }),
    { code: 'TOO_MANY_PHOTOS', message: `A listing can have ${MAX_FLOOR_PLANS} floor plans. Remove one to add another.` },
  );
  // Floor plans do not use up photo room.
  await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  const listed = await photos.list(listing.id, owner);
  assert.deepEqual(
    listed.map((item) => item.kind),
    ['photo', 'photo', ...Array.from({ length: MAX_FLOOR_PLANS }, () => 'floor_plan')],
    'photos first, then floor plans',
  );
});

test('a photo is tagged, retagged and untagged; the cap is 30 photos', async () => {
  const { photos, listing, owner } = await setup();
  assert.equal(MAX_PHOTOS, 30);
  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  assert.equal((await photos.update(listing.id, photo.id, owner, { tag: 'balcony' }))[0]?.tag, 'balcony');
  assert.equal((await photos.update(listing.id, photo.id, owner, { tag: null }))[0]?.tag, null);
});

test('an admin removes a photo: hidden from the public, shown to its owner with the reason', async () => {
  const { photos, repository, listing, owner, stranger, admin, pg } = await setup();
  const { service, audited } = moderation(repository);
  const cover = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'photo', tag: 'exterior' });
  const second = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const third = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const plan = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'floor_plan', tag: null });

  await service.removePhoto(listing.id, cover.id, { reason: '  Shows the neighbour’s house  ' }, admin);

  // The owner sees it, removed, with the reason; the oldest live photo is the cover now.
  const own = await photos.list(listing.id, owner);
  const removed = own.find((item) => item.id === cover.id);
  assert.equal(removed?.removedReason, 'Shows the neighbour’s house');
  assert.equal(removed?.isCover, false);
  assert.equal(own.find((item) => item.id === second.id)?.isCover, true);
  assert.equal(own.filter((item) => item.isCover).length, 1);

  // The public page, search cover and moderation queue never carry it.
  const page = await service.findPublic(listing.listingCode);
  assert.deepEqual(page.photos?.map((item) => item.id), [second.id, third.id]);
  assert.deepEqual(page.floorPlans?.map((item) => item.id), [plan.id]);
  assert.equal(page.coverImageUrl, second.url);
  assert.equal('removedReason' in (page.photos?.[0] ?? {}), false);
  const search = await service.search({});
  assert.equal(search.items.find((item) => item.id === listing.id)?.coverImageUrl, second.url);
  const queued = (await service.moderationQueue()).find((item) => item.id === listing.id);
  assert.deepEqual(queued?.photos.map((item) => [item.id, item.kind]), [
    [second.id, 'photo'],
    [third.id, 'photo'],
    [plan.id, 'floor_plan'],
  ]);

  // Its bytes go to the owner and admins only.
  await assert.rejects(photos.file(cover.id, null), { code: 'PHOTO_NOT_FOUND' });
  await assert.rejects(photos.file(cover.id, { id: stranger, staffRoles: [] }), { code: 'PHOTO_NOT_FOUND' });
  await photos.file(cover.id, { id: owner, staffRoles: [] });
  await photos.file(cover.id, { id: admin, staffRoles: ['head_admin'] });

  // The owner was told, and the removal is in the audit log.
  const notices = await pg.query<{ kind: string; title: string; body: string; link: string }>(
    `select kind, title, body, link from notifications.notifications where user_id = $1`,
    [owner],
  );
  assert.deepEqual(notices.rows, [
    {
      kind: 'listing_photo_removed',
      title: 'A photo was removed',
      body: `We removed a photo from ${listing.listingCode}: "Shows the neighbour’s house"`,
      link: '/sell/listed',
    },
  ]);
  assert.equal((audited[0] as { action: string }).action, 'listing.photo_removed_by_admin');

  // Twice is a conflict; a removed photo cannot be revived, only deleted.
  await assert.rejects(service.removePhoto(listing.id, cover.id, { reason: 'Again' }, admin), {
    code: 'PHOTO_ALREADY_REMOVED',
  });
  await assert.rejects(photos.update(listing.id, cover.id, owner, { isCover: true }), { code: 'PHOTO_REMOVED' });
  await assert.rejects(photos.update(listing.id, cover.id, owner, { tag: 'view' }), { code: 'PHOTO_REMOVED' });
  await photos.remove(listing.id, cover.id, owner);
  assert.equal((await photos.list(listing.id, owner)).some((item) => item.id === cover.id), false);
});

test('a listing whose only live image is a floor plan does not count as having photos', async () => {
  const { photos, repository, listing, owner, admin } = await setup();
  const { service } = moderation(repository);
  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg', { kind: 'floor_plan', tag: null });
  const withPhotos = async () =>
    (await service.search({ hasPhotos: true })).items.some((item) => item.id === listing.id);
  assert.equal(await withPhotos(), true);

  await service.removePhoto(listing.id, photo.id, { reason: 'Blurred' }, admin);

  assert.equal(await withPhotos(), false);
  const found = (await service.search({})).items.find((item) => item.id === listing.id);
  assert.equal(found?.coverImageUrl ?? null, null);
});

test('a removed photo does not count toward the cap', async () => {
  const { photos, repository, listing, owner, admin } = await setup();
  const { service } = moderation(repository);
  const added = [];
  for (let index = 0; index < MAX_PHOTOS; index += 1) {
    added.push(await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg'));
  }
  await service.removePhoto(listing.id, added[3]!.id, { reason: 'Blurred' }, admin);

  await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  await assert.rejects(photos.add(listing.id, owner, phonePhoto(), 'image/jpeg'), { code: 'TOO_MANY_PHOTOS' });
});

test('removal needs a real reason and a photo on that listing', async () => {
  const { photos, repository, listing, owner, admin } = await setup();
  const { service } = moderation(repository);
  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  await assert.rejects(service.removePhoto(listing.id, photo.id, { reason: '   x  ' }, admin), {
    code: 'FEEDBACK_REQUIRED',
  });
  await assert.rejects(service.removePhoto(listing.id, randomUUID(), { reason: 'Blurred' }, admin), {
    code: 'PHOTO_NOT_FOUND',
  });
  // Removing the last photo leaves no cover rather than a removed one.
  await service.removePhoto(listing.id, photo.id, { reason: 'Blurred' }, admin);
  const page = await service.findPublic(listing.listingCode);
  assert.equal(page.coverImageUrl, null);
  assert.deepEqual(page.photos, []);
});

test('an admin removes a video or a voice-over on its own: off the public page and its file, the poster told', async () => {
  const { repository, listing, owner, stranger, admin, pg, root } = await setup();
  const { service, audited } = moderation(repository);
  const storage = new StorageService(root);
  const cases = [
    { kind: 'video', media: new ListingVideoService(repository, storage), type: 'video/mp4', head: Buffer.from('\0\0\0\x18ftypisom', 'latin1') },
    {
      kind: 'voice_over',
      media: new ListingVideoService(repository, storage, LISTING_VOICE_OVER),
      type: 'audio/webm',
      head: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]),
    },
  ] as const;
  const ids: Record<string, string> = {};
  for (const { kind, media, type, head } of cases) {
    const upload = await media.start(listing.id, owner, { contentType: type, sizeBytes: head.length });
    await media.piece(listing.id, owner, upload.uploadId, 0, head);
    ids[kind] = (await media.complete(listing.id, owner, upload.uploadId)).id;
  }
  const before = await service.findPublic(listing.listingCode);
  assert.equal(before.video?.id, ids.video);
  assert.equal(before.voiceOver?.id, ids.voice_over);

  for (const { kind, media } of cases) {
    await service.removePhoto(listing.id, ids[kind]!, { reason: 'Shows the owner’s phone number' }, admin);

    // The public page and an anonymous or stranger's request no longer get it.
    await assert.rejects(media.file(ids[kind]!, null), { code: 'VIDEO_NOT_FOUND' });
    await assert.rejects(media.file(ids[kind]!, { id: stranger, staffRoles: [] }), { code: 'VIDEO_NOT_FOUND' });
    // Its poster and admins still can.
    (await media.file(ids[kind]!, { id: owner, staffRoles: [] })).stream.destroy();
    (await media.file(ids[kind]!, { id: admin, staffRoles: ['head_admin'] })).stream.destroy();
    assert.equal(await media.mine(listing.id, owner), null);
  }
  const after = await service.findPublic(listing.listingCode);
  assert.equal(after.video, null);
  assert.equal(after.voiceOver, null);
  const queued = (await service.moderationQueue()).find((item) => item.id === listing.id);
  assert.equal(queued?.video ?? null, null);
  assert.equal(queued?.voiceOver ?? null, null);

  const notices = await pg.query<{ title: string; body: string }>(
    `select title, body from notifications.notifications where user_id = $1 order by created_at`,
    [owner],
  );
  assert.deepEqual(
    notices.rows.map((row) => row.title),
    ['A video was removed', 'A voice-over was removed'],
  );
  assert.deepEqual(
    audited.map((entry) => (entry as { detail: { kind: string } }).detail.kind),
    ['video', 'voice_over'],
  );
  await assert.rejects(service.removePhoto(listing.id, ids.video!, { reason: 'Again' }, admin), {
    code: 'PHOTO_ALREADY_REMOVED',
  });
});

test('an admin cannot remove a half-uploaded video, and the poster photo routes never touch a video', async () => {
  const { repository, listing, owner, admin, photos, root } = await setup();
  const { service } = moderation(repository);
  const videos = new ListingVideoService(repository, new StorageService(root));
  const upload = await videos.start(listing.id, owner, { contentType: 'video/mp4', sizeBytes: 12 });

  await assert.rejects(service.removePhoto(listing.id, upload.uploadId, { reason: 'Blurred' }, admin), {
    code: 'PHOTO_NOT_FOUND',
  });
  await assert.rejects(photos.update(listing.id, upload.uploadId, owner, { isCover: true }));
});
