import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import sharp from 'sharp';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { StorageService } from '../../../platform/storage/storage.service.js';
import { EstateRepository } from '../listings/listings.repository.js';
import { EstateService } from '../listings/listings.service.js';
import { ListingPhotosService, MAX_PHOTOS } from './listing-photos.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * Listing photos against real migrations, a real Postgres and a real disk.
 * The interesting failures here — two covers, a 21st photo, a file left behind
 * by a refused upload — only exist where the database and the disk meet.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const GPS = Buffer.from('GPS 15.4589N 75.0078E', 'latin1');

/** A small JPEG whose EXIF carries a location. */
function phonePhoto(): Buffer {
  const exif = Buffer.concat([Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\0', 'latin1'), GPS]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 0]), exif]);
  app1.writeUInt16BE(exif.length + 2, 2);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    app1,
    Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0]),
    Buffer.from([0x11, 0x22, 0xff, 0xd9]),
  ]);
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
    photos: new ListingPhotosService(repository, new StorageService(root)),
    filesOnDisk: async () => (await readdir(join(root, 'listings')).catch(() => [])).length,
    readStored: async (id: string) => {
      const { stream } = await new ListingPhotosService(repository, new StorageService(root)).file(id, {
        id: owner,
        role: 'user',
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

test("someone else's listing is not found, for every photo action", async () => {
  const { photos, listing, owner, stranger } = await setup();
  const mine = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  const notFound = { code: 'LISTING_NOT_FOUND' };
  await assert.rejects(photos.list(listing.id, stranger), notFound);
  await assert.rejects(photos.add(listing.id, stranger, phonePhoto(), 'image/jpeg'), notFound);
  await assert.rejects(photos.makeCover(listing.id, mine.id, stranger), notFound);
  await assert.rejects(photos.remove(listing.id, mine.id, stranger), notFound);
});

test('the photo after the limit is refused and leaves no file behind', async () => {
  const { photos, listing, owner, filesOnDisk } = await setup();

  for (let index = 0; index < MAX_PHOTOS; index += 1) {
    await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  }

  await assert.rejects(photos.add(listing.id, owner, phonePhoto(), 'image/jpeg'), {
    code: 'TOO_MANY_PHOTOS',
  });
  assert.equal(await filesOnDisk(), MAX_PHOTOS);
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

  const afterChoice = await photos.makeCover(listing.id, third.id, owner);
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
  assert.equal(await filesOnDisk(), 2);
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

  await assert.rejects(photos.makeCover(listing.id, elsewhere.id, owner), { code: 'PHOTO_NOT_FOUND' });
  await assert.rejects(photos.remove(listing.id, elsewhere.id, owner), { code: 'PHOTO_NOT_FOUND' });
});

test('photos of a hidden listing are served to its owner and admins only', async () => {
  const { pg, photos, listing, owner, stranger, admin } = await setup();
  const photo = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  // Published: anyone, signed in or not.
  await photos.file(photo.id, null);

  await pg.query(`update estate.listings set status = 'paused' where id = $1`, [listing.id]);

  await assert.rejects(photos.file(photo.id, null), { code: 'PHOTO_NOT_FOUND' });
  await assert.rejects(photos.file(photo.id, { id: stranger, role: 'user' }), {
    code: 'PHOTO_NOT_FOUND',
  });
  await photos.file(photo.id, { id: owner, role: 'user' });
  await photos.file(photo.id, { id: admin, role: 'admin' });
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

test('the public listing page carries every photo, cover first', async () => {
  const { photos, repository, listing, owner } = await setup();
  const first = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  const second = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');
  await photos.makeCover(listing.id, second.id, owner);

  const page = await new EstateService(repository).findPublic(listing.listingCode);

  assert.equal(page.coverImageUrl, second.url);
  assert.deepEqual(page.photos?.map((photo) => photo.id), [second.id, first.id]);
});

test('the stored bytes are exactly what the stripper produced', async () => {
  // Guards the order of operations: strip, then store. Storing first would
  // write the GPS to disk even if the served copy were clean.
  const { photos, listing, owner, root } = await setup();
  await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

  const [name] = await readdir(join(root, 'listings'));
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
  const { photos, listing, owner } = await setup();
  // The phone-photo fixture is too small for an image library to decode, as
  // photos stored before copies existed have none: both fall back.
  const added = await photos.add(listing.id, owner, phonePhoto(), 'image/jpeg');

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
    const { pg, repository, listing } = await setup();
    await approve(pg, listing.id);

    const upload = await repository.startVideo(
      listing.id,
      { storageKey: `uploads/${kind}.part`, contentType: kind === 'video' ? 'video/mp4' : 'audio/mpeg', sizeBytes: 1_000 },
      kind,
    );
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

  await photos.makeCover(listing.id, second.id, owner);
  await photos.remove(listing.id, first.id, owner);

  assert.notEqual(await reviewedAt(pg, listing.id), null);
});
