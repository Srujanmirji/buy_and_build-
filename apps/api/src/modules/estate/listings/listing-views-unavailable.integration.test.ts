import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotFoundError } from '../../../platform/http/app-error.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { LISTING_VOICE_OVER, ListingVideoService } from '../photos/listing-video.service.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const user = async (phone: string) =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [phone]))
      .rows[0]!.id;
  const owner = await user('+919800000401');
  const stranger = await user('+919800000402');

  const estate = new EstateService(new EstateRepository(db as never));
  const listing = await estate.submit(
    {
      title: 'Corner flat',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 60_00_000_00,
    },
    owner,
  );
  const setStatus = (status: string) =>
    pg.query('update estate.listings set status = $1 where id = $2', [status, listing.id]);
  const views = async () =>
    (await estate.listMine(owner)).find((mine) => mine.id === listing.id)?.viewCount;

  return { estate, listing, owner, stranger, setStatus, views, pg };
}

test('a stranger or an anonymous visitor counts as a view; the owner does not', async () => {
  const { estate, listing, owner, stranger, setStatus, views } = await setup();
  await setStatus('published');

  await estate.recordView(listing.listingCode, stranger);
  await estate.recordView(listing.listingCode, null);
  await estate.recordView(listing.listingCode, owner);

  assert.equal(await views(), 2);
});

test('nothing is counted unless the listing is published', async () => {
  const { estate, listing, stranger, setStatus, views } = await setup();

  for (const status of ['draft', 'pending_review', 'paused', 'unavailable', 'rejected', 'archived']) {
    await setStatus(status);
    await estate.recordView(listing.listingCode, stranger);
  }
  await estate.recordView('NO-SUCH-CODE', stranger);

  assert.equal(await views(), 0);
});

test('a view that cannot be counted does not fail the read', async () => {
  const failing = new EstateService({
    recordView: async () => {
      throw new Error('database down');
    },
  } as never);

  await assert.doesNotReject(failing.recordView('ANY', null));
});

test('a public read never carries the view count', async () => {
  const { estate, listing, setStatus } = await setup();
  await setStatus('published');

  assert.equal('viewCount' in (await estate.findPublic(listing.listingCode)), false);
  assert.equal('viewCount' in (await estate.search({} as never)).items[0]!, false);
});

test('a paused listing yields a minimal stub with nothing private', async () => {
  const { estate, listing, setStatus } = await setup();
  await setStatus('paused');

  const stub = await estate.findUnavailable(listing.listingCode);

  assert.deepEqual(stub, {
    listingCode: listing.listingCode,
    title: 'Corner flat',
    city: 'Hubballi',
    localityPublic: 'Vidyanagar',
    propertyType: 'apartment',
    reason: 'paused',
  });
});

test('every other status and unknown codes are the same not-found', async () => {
  const { estate, listing, setStatus } = await setup();
  const messages = new Set<string>();

  for (const status of ['draft', 'pending_review', 'under_review', 'rejected', 'archived', 'published', 'unavailable']) {
    await setStatus(status);
    await assert.rejects(estate.findUnavailable(listing.listingCode), (error: unknown) => {
      assert.ok(error instanceof NotFoundError);
      messages.add(`${error.code}|${error.message}`);
      return true;
    });
  }
  await assert.rejects(estate.findUnavailable('NO-SUCH-CODE'), (error: unknown) => {
    assert.ok(error instanceof NotFoundError);
    messages.add(`${error.code}|${error.message}`);
    return true;
  });

  assert.equal(messages.size, 1);
});

test('a paused listing still gets similar listings', async () => {
  const { estate, listing, setStatus } = await setup();
  await setStatus('paused');

  assert.deepEqual(await estate.similar(listing.listingCode), { items: [] });
});

test('an expired listing yields the same stub, saying it expired, and still gets similar listings', async () => {
  const { estate, listing, setStatus } = await setup();
  await setStatus('expired');

  assert.deepEqual(await estate.findUnavailable(listing.listingCode), {
    listingCode: listing.listingCode,
    title: 'Corner flat',
    city: 'Hubballi',
    localityPublic: 'Vidyanagar',
    propertyType: 'apartment',
    reason: 'expired',
  });
  assert.deepEqual(await estate.similar(listing.listingCode), { items: [] });
});

test('a saved listing that expires or is paused stays saved as a stub; one taken down drops out', async () => {
  const { estate, listing, stranger, setStatus } = await setup();
  await setStatus('published');
  await estate.addToShortlist(stranger, listing.listingCode);

  await setStatus('expired');
  const expired = await estate.shortlist(stranger);
  assert.deepEqual(expired.items, []);
  assert.deepEqual(expired.noLongerListed, [
    {
      listingCode: listing.listingCode,
      title: 'Corner flat',
      city: 'Hubballi',
      localityPublic: 'Vidyanagar',
      propertyType: 'apartment',
      reason: 'expired',
    },
  ]);

  await setStatus('paused');
  assert.equal((await estate.shortlist(stranger)).noLongerListed?.[0]?.reason, 'paused');

  await setStatus('rejected');
  assert.deepEqual(await estate.shortlist(stranger), { items: [], noLongerListed: [] });
});

test('a voice-over a moderator removed is not offered on the public page', async () => {
  const { estate, listing, owner, stranger, setStatus, pg } = await setup();
  await setStatus('published');
  const repository = new EstateRepository(drizzle(pg) as never);
  const file = { storageKey: 'listing-voice_over/test', contentType: 'audio/mp4', sizeBytes: 1000 };
  const started = await repository.startVideo(listing.id, file, 'voice_over', owner);
  assert.ok(started.id);
  const upload = { id: started.id };
  const url = `/v1/listings/voice_overs/${upload.id}`;
  await repository.finishVideo(upload.id, listing.id, file.storageKey, url, 'voice_over');
  assert.equal((await estate.findPublic(listing.listingCode)).voiceOver?.url, url);

  await pg.query(`update estate.listing_media set removed_at = now(), removed_reason = 'Shows a phone number' where id = $1`, [
    upload.id,
  ]);
  assert.equal((await estate.findPublic(listing.listingCode)).voiceOver, null);

  // A saved file URL must not keep playing it either; its poster still can.
  const storage = { read: async () => ({ contentType: 'audio/mp4', sizeBytes: 1000, stream: Readable.from([]) }) };
  const voiceOvers = new ListingVideoService(repository as never, storage as never, LISTING_VOICE_OVER);
  await assert.rejects(voiceOvers.file(upload.id, null), NotFoundError);
  await assert.rejects(voiceOvers.file(upload.id, { id: stranger, staffRoles: [] }), NotFoundError);
  assert.equal((await voiceOvers.file(upload.id, { id: owner, staffRoles: [] })).sizeBytes, 1000);
});
