import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { AdminRepository } from '../../admin/admin.repository.js';
import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * A moderator decides "Keep & pay ₹400" from the queue, so the queue must show
 * what they are approving: the description, the photos and the video, and a
 * warning when the text carries a phone number that would skip contact gating.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

/** Counts how the queue reaches the media, so a per-listing query shows up. */
class CountingRepository extends EstateRepository {
  calls = { batch: 0, perListing: 0 };

  override async listMediaFor(listingIds: string[]) {
    this.calls.batch += 1;
    return super.listMediaFor(listingIds);
  }

  override async listPhotos(listingId: string) {
    this.calls.perListing += 1;
    return super.listPhotos(listingId);
  }

  override async findVideo(...args: Parameters<EstateRepository['findVideo']>) {
    this.calls.perListing += 1;
    return super.findVideo(...args);
  }
}

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const poster = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000400') returning id`,
    )
  ).rows[0]!.id;

  const repository = new CountingRepository(db as never);
  const estate = new EstateService(
    repository,
    { record: async () => undefined },
    new NotificationsService(new NotificationsRepository()),
    {
      async awardForApprovedListing() {
        return { paid: false as const, reason: 'no_referral_code' as const };
      },
    },
  );

  const submit = (title: string, description: string, relationship: 'owner' | 'authorized_agent' = 'owner') =>
    estate.submit(
      {
        title,
        description,
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        salePricePaise: 4_500_000_000,
        builtUpAreaSqft: 1100,
        totalFloors: 4,
        propertyFloor: 2,
        relationship,
      },
      poster,
    );

  const addPhoto = async (listingId: string) => {
    const id = randomUUID();
    await repository.addPhoto(
      {
        id,
        listingId,
        contentType: 'image/jpeg',
        sizeBytes: 1000,
        storageKey: `listing-photos/${id}.jpg`,
        url: `/v1/listings/photos/${id}`,
        kind: 'photo',
        tag: null,
      },
      20,
      poster,
    );
    return id;
  };

  const addVideo = async (
    listingId: string,
    contentType: string,
    isFinished: boolean,
    kind: 'video' | 'voice_over' = 'video',
  ) => {
    const file = { storageKey: `listing-${kind}/${randomUUID()}`, contentType, sizeBytes: 1000 };
    const upload = await repository.startVideo(listingId, file, kind, poster);
    assert.ok(upload.id);
    const url = `/v1/listings/${kind}s/${upload.id}`;
    if (isFinished) await repository.finishVideo(upload.id, listingId, file.storageKey, url, kind);
    return { id: upload.id, url };
  };

  const admin = new AdminRepository(db as never);

  return { admin, estate, repository, poster, submit, addPhoto, addVideo };
}

test('the queue shows the description, the photos cover first, the video and the voice-over', async () => {
  const { estate, repository, submit, addPhoto, addVideo } = await setup();
  const listing = await submit('2 BHK in Vidyanagar', 'East facing, near the park.');
  const first = await addPhoto(listing.id);
  const second = await addPhoto(listing.id);
  await repository.setCoverPhoto(listing.id, second);
  const video = await addVideo(listing.id, 'video/mp4', true);
  const voiceOver = await addVideo(listing.id, 'audio/mp4', true, 'voice_over');

  const [item] = await estate.moderationQueue();

  assert.equal(item?.id, listing.id);
  assert.equal(item?.description, 'East facing, near the park.');
  assert.deepEqual(
    item?.photos.map((photo) => [photo.id, photo.isCover]),
    [
      [second, true],
      [first, false],
    ],
  );
  assert.equal(item?.photos[0]?.url, `/v1/listings/photos/${second}`);
  assert.deepEqual(item?.video, { id: video.id, url: video.url, contentType: 'video/mp4' });
  assert.deepEqual(item?.voiceOver, {
    id: voiceOver.id,
    url: voiceOver.url,
    contentType: 'audio/mp4',
  });
  assert.equal(item?.hasContactDetails, false);
});

test('a phone number in the title, description or any public text field is flagged, a platform code is not', async () => {
  const { estate, repository, poster, submit } = await setup();
  // Submit now refuses these; listings from before that rule are written directly.
  const legacy = (title: string, description: string, landmark?: string) =>
    repository.create({
      title,
      description,
      landmark,
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 4_500_000_000,
      status: 'published',
      postedByUserId: poster,
    });
  await legacy('3 BHK on Gokul Road', 'Genuine buyers call 98450 12345.');
  await legacy('Call 98450 12345 for this plot', 'Corner plot.');
  await legacy('Villa near the temple', 'Quiet street.', 'Opp. temple, WhatsApp 98450 12345');
  await submit('2 BHK in Vidyanagar', 'Shop No 12. Same building as PROP-2026-000001.');

  const flags = Object.fromEntries(
    (await estate.moderationQueue()).map((item) => [item.title, item.hasContactDetails]),
  );

  assert.deepEqual(flags, {
    '3 BHK on Gokul Road': true,
    'Call 98450 12345 for this plot': true,
    // Every public text field, not only the title and description.
    'Villa near the temple': true,
    '2 BHK in Vidyanagar': false,
  });
});

test('an unfinished or unplayable video or voice-over is left out', async () => {
  const { estate, submit, addVideo } = await setup();
  const uploading = await submit('2 BHK in Vidyanagar', 'Still uploading.');
  await addVideo(uploading.id, 'video/mp4', false);
  await addVideo(uploading.id, 'audio/mp4', false, 'voice_over');
  const quicktime = await submit('3 BHK on Gokul Road', 'Recorded in portrait.');
  await addVideo(quicktime.id, 'video/quicktime', true);

  const queue = await estate.moderationQueue();

  assert.deepEqual(
    queue.map((item) => [item.video, item.voiceOver]),
    [
      [null, null],
      [null, null],
    ],
  );
});

test('media for the whole page comes from one query, each to its own listing', async () => {
  const { estate, repository, submit, addPhoto } = await setup();
  const a = await submit('2 BHK in Vidyanagar', 'A.');
  const b = await submit('3 BHK on Gokul Road', 'B.');
  const c = await submit('Plot in Keshwapur', 'No photos yet.');
  const photoA = await addPhoto(a.id);
  const photoB = await addPhoto(b.id);

  const queue = await estate.moderationQueue();

  assert.deepEqual(repository.calls, { batch: 1, perListing: 0 });
  // By id: listings submitted in the same instant have no fixed queue order.
  assert.deepEqual(
    Object.fromEntries(queue.map((item) => [item.id, item.photos.map((photo) => photo.id)])),
    { [a.id]: [photoA], [b.id]: [photoB], [c.id]: [] },
  );
});

test('the queue shows a moderator the poster\'s private review fields; the public page does not', async () => {
  const { estate, poster } = await setup();
  const listing = await estate.submit(
    {
      title: 'Two bedroom flat',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 4_500_000_000,
      isExclusive: true,
      shownBy: 'neighbour',
      secondaryPhone: '98450 12345',
      unitNoPrivate: 'B-204',
      exactAddressPrivate: '12 Temple Road, Vidyanagar',
    },
    poster,
  );

  const item = (await estate.moderationQueue()).find((entry) => entry.id === listing.id);

  assert.equal(item?.isExclusive, true);
  assert.equal(item?.shownBy, 'neighbour');
  assert.equal(item?.secondaryPhone, '+919845012345');
  assert.equal(item?.unitNumber, 'B-204');
  assert.equal(item?.exactAddress, '12 Temple Road, Vidyanagar');
  // Every field the post form collects, as the public page reads it.
  assert.equal(item?.details.salePricePaise, 4_500_000_000);
  assert.equal(item?.details.localityPublic, 'Vidyanagar');
  const shown = JSON.parse(JSON.stringify(await estate.findPublic(listing.listingCode))) as Record<string, unknown>;
  for (const key of ['isExclusive', 'shownBy', 'secondaryPhone', 'unitNumber', 'exactAddress', 'details']) assert.ok(!(key in shown), key);
});

test('hidden listings come first, then live ones, each oldest first', async () => {
  const { estate, submit } = await setup();
  const live = await submit('Live, oldest', 'East facing.');
  const hidden = await submit('Hidden, older', 'West facing.', 'authorized_agent');
  const newerLive = await submit('Live, newer', 'North facing.');
  const newerHidden = await submit('Hidden, newer', 'South facing.', 'authorized_agent');

  const queue = await estate.moderationQueue();

  assert.deepEqual(
    queue.map((item) => [item.id, item.status]),
    [
      [hidden.id, 'pending_review'],
      [newerHidden.id, 'pending_review'],
      [live.id, 'published'],
      [newerLive.id, 'published'],
    ],
  );
});

test('the admin count is the queue, hidden listings included', async () => {
  const { admin, estate, poster, submit } = await setup();
  await submit('Live', 'East facing.');
  const hidden = await submit('Hidden', 'West facing.', 'authorized_agent');
  const count = async () => (await admin.getOverview()).awaitingReview;

  assert.equal(await count(), 2);
  assert.equal((await estate.moderationQueue()).length, 2);

  await estate.moderate(hidden.id, { decision: 'approve' }, poster);

  assert.equal(await count(), 1);
  assert.equal((await estate.moderationQueue()).length, 1);
});

