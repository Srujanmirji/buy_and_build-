import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import type { UpdateListingRequest } from '@buybuild/contracts/types';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * A poster correcting their own listing, and marking it sold or rented.
 *
 * Against real migrations, because the parts worth testing are the ones the
 * database owns: who the listing belongs to, the check constraints a bad edit
 * would violate, and whether a sold listing still leaves search.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000080;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;

  const poster = await user();
  const estate = new EstateService(new EstateRepository(db as never));

  const listing = await estate.submit(
    {
      title: '3 BHK near Gokul Road',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Gokul Road',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      salePricePaise: 7_500_000_000,
      builtUpAreaSqft: 1450,
      totalFloors: 4,
      propertyFloor: 3,
    },
    poster,
  );

  const inSearch = async () =>
    (await estate.search({ city: 'Hubballi' })).items.some((item) => item.id === listing.id);

  const reviewedAt = async () =>
    (
      await pg.query<{ reviewed_at: string | null }>(
        'select reviewed_at from estate.listings where id = $1',
        [listing.id],
      )
    ).rows[0]!.reviewed_at;

  return { pg, user, poster, estate, listing, inSearch, reviewedAt };
}

test('the poster corrects the price and the title, and the public page shows it', async () => {
  const { poster, estate, listing } = await setup();

  const updated = await estate.update(listing.id, poster, {
    title: '3 BHK near Gokul Road, Hubballi',
    salePricePaise: 7_200_000_000,
  });

  assert.equal(updated.title, '3 BHK near Gokul Road, Hubballi');
  assert.equal(updated.salePricePaise, 7_200_000_000);

  const page = await estate.findPublic(listing.listingCode);
  assert.equal(page.title, '3 BHK near Gokul Road, Hubballi');
  assert.equal(page.salePricePaise, 7_200_000_000);
});

test('an edit leaves alone what it does not mention', async () => {
  const { poster, estate, listing } = await setup();

  await estate.update(listing.id, poster, { title: 'Renamed' });

  const page = await estate.findPublic(listing.listingCode);
  assert.equal(page.builtUpAreaSqft, 1450, 'the area was not in the patch');
  assert.equal(page.salePricePaise, 7_500_000_000, 'the price was not in the patch');
});

test('a patch is checked against what is already stored, not only against itself', async () => {
  const { poster, estate, listing } = await setup();

  // 1600 is larger than the stored built-up area of 1450. The patch alone
  // looks fine; the merged listing does not.
  await assert.rejects(
    () => estate.update(listing.id, poster, { carpetAreaSqft: 1600 }),
    /carpet area/i,
  );

  await assert.rejects(
    () => estate.update(listing.id, poster, { propertyFloor: 9 }),
    /above the building/i,
  );

  const page = await estate.findPublic(listing.listingCode);
  assert.equal(page.carpetAreaSqft, null, 'the refused edit changed nothing');
});

test('a sale cannot have its price taken away', async () => {
  const { poster, estate, listing } = await setup();

  // There is no way to send "remove this": an absent field means unchanged,
  // which is what keeps a priced sale priced however it is edited.
  const updated = await estate.update(listing.id, poster, {
    salePricePaise: undefined,
    title: 'Still for sale',
  });

  assert.equal(updated.salePricePaise, 7_500_000_000);
});

test('somebody else cannot edit it, and is not told it exists', async () => {
  const { user, estate, listing } = await setup();
  const stranger = await user();

  await assert.rejects(
    () => estate.update(listing.id, stranger, { title: 'Mine now' }),
    /No such listing/,
  );
  await assert.rejects(
    () => estate.setAvailability(listing.id, stranger, { isAvailable: false }),
    /No such listing/,
  );

  const page = await estate.findPublic(listing.listingCode);
  assert.equal(page.title, '3 BHK near Gokul Road');
});

test('editing an approved listing puts it back in the queue', async () => {
  const { pg, poster, estate, listing, reviewedAt } = await setup();

  await pg.query('update estate.listings set reviewed_at = now() where id = $1', [listing.id]);
  assert.notEqual(await reviewedAt(), null);

  await estate.update(listing.id, poster, { title: 'Something else entirely' });

  assert.equal(await reviewedAt(), null, 'a reviewer approved the words they read');
  assert.equal((await estate.moderationQueue()).length, 1);
});

test('marked sold, it leaves search but keeps its page', async () => {
  const { poster, estate, listing, inSearch } = await setup();

  assert.equal(await inSearch(), true);

  const closed = await estate.setAvailability(listing.id, poster, { isAvailable: false });
  assert.equal(closed.status, 'unavailable');
  assert.equal(await inSearch(), false);

  const page = await estate.findPublic(listing.listingCode);
  assert.equal(page.isAvailable, false, 'the page says the property is gone');
  assert.equal(page.title, '3 BHK near Gokul Road');
});

test('a sale that falls through goes back on the market', async () => {
  const { poster, estate, listing, inSearch } = await setup();

  await estate.setAvailability(listing.id, poster, { isAvailable: false });
  const relisted = await estate.setAvailability(listing.id, poster, { isAvailable: true });

  assert.equal(relisted.status, 'published');
  assert.equal(await inSearch(), true);
  assert.equal((await estate.findPublic(listing.listingCode)).isAvailable, true);
});

test('a sold listing can still be corrected', async () => {
  const { poster, estate, listing } = await setup();

  await estate.setAvailability(listing.id, poster, { isAvailable: false });
  const updated = await estate.update(listing.id, poster, { title: 'Sold, and spelled right' });

  assert.equal(updated.title, 'Sold, and spelled right');
  assert.equal(updated.status, 'unavailable', 'correcting it did not put it back on sale');
});

test('a listing an admin took down is finished with', async () => {
  const { pg, poster, estate, listing } = await setup();

  await pg.query(`update estate.listings set status = 'rejected' where id = $1`, [listing.id]);

  await assert.rejects(
    () => estate.update(listing.id, poster, { title: 'Try again' }),
    /taken down/i,
  );
  await assert.rejects(
    () => estate.setAvailability(listing.id, poster, { isAvailable: true }),
    /taken down/i,
  );
});

test('paused by its owner, it leaves search and its page until resumed', async () => {
  const { poster, estate, listing, inSearch } = await setup();

  const paused = await estate.setPaused(listing.id, poster, { isPaused: true });
  assert.equal(paused.status, 'paused');
  assert.equal(await inSearch(), false);
  await assert.rejects(estate.findPublic(listing.listingCode), { code: 'LISTING_NOT_FOUND' });

  const resumed = await estate.setPaused(listing.id, poster, { isPaused: false });
  assert.equal(resumed.status, 'published');
  assert.equal(await inSearch(), true);
});

test('only live ↔ paused and live ↔ sold: a listing our team hid cannot be brought back by its owner', async () => {
  const { pg, poster, estate, listing, inSearch } = await setup();
  // Hidden while our team checks reports about it.
  await pg.query(`update estate.listings set status = 'under_review' where id = $1`, [listing.id]);

  for (const attempt of [
    () => estate.setAvailability(listing.id, poster, { isAvailable: false }),
    () => estate.setAvailability(listing.id, poster, { isAvailable: true }),
    () => estate.setPaused(listing.id, poster, { isPaused: true }),
    () => estate.setPaused(listing.id, poster, { isPaused: false }),
  ]) {
    await assert.rejects(attempt, { code: 'LISTING_STATE' });
  }
  assert.equal(await inSearch(), false);

  // A paused listing is not marked sold, and a sold one is not paused.
  await pg.query(`update estate.listings set status = 'published' where id = $1`, [listing.id]);
  await estate.setPaused(listing.id, poster, { isPaused: true });
  await assert.rejects(estate.setAvailability(listing.id, poster, { isAvailable: false }), { code: 'LISTING_STATE' });
});

test('the owner can add or correct how the title is held on a sale', async () => {
  const { poster, estate, listing } = await setup();

  await estate.update(listing.id, poster, { ownershipType: 'cooperative_society' });
  assert.equal((await estate.findPublic(listing.listingCode)).ownershipType, 'cooperative_society');
});

test('a phone number or email in the text is refused on submit, edit and draft, and nothing is saved', async () => {
  const { pg, poster, estate, listing } = await setup();
  const refusal = {
    code: 'DESCRIPTION_HAS_CONTACT_DETAILS',
    message: 'Remove phone numbers, emails and links from the description; buyers reach you through Buy N Build.',
  };

  await assert.rejects(estate.update(listing.id, poster, { description: 'Call 98450 12345' }), refusal);
  await assert.rejects(estate.update(listing.id, poster, { title: 'Mail me at a@b.co' }), {
    code: 'TITLE_HAS_CONTACT_DETAILS',
  });
  assert.equal((await estate.findPublic(listing.listingCode)).description, '');

  const draft = await estate.startDraft(
    { purpose: 'rent', propertyType: 'apartment', relationship: 'owner' },
    poster,
  );
  await assert.rejects(estate.update(draft.id, poster, { description: 'WhatsApp +91 98450 12345' }), refusal);

  // Text saved before the rule (written here straight to the table) is caught on publish.
  await pg.query(
    `update estate.listings set title = '2 BHK', locality_public = 'Vidyanagar', city = 'Hubballi',
       state = 'Karnataka', description = 'Call 98450 12345' where id = $1`,
    [draft.id],
  );
  await assert.rejects(estate.publish(draft.id, poster), refusal);

  const before = (await pg.query('select count(*)::int as n from estate.listings')).rows[0];
  await assert.rejects(
    estate.submit(
      {
        title: '2 BHK',
        description: 'owner@example.com',
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
      },
      poster,
    ),
    refusal,
  );
  assert.deepEqual((await pg.query('select count(*)::int as n from estate.listings')).rows[0], before);

  // A listing code, a price and a pincode are fine.
  await estate.update(listing.id, poster, {
    description: 'See PROP-2026-000001 too. Asking ₹65,00,000, pincode 580029.',
  });
});

test('a number in any other public text field is refused on submit, draft, edit and publish', async () => {
  const { pg, poster, estate, listing } = await setup();
  const base = {
    title: '2 BHK',
    purpose: 'sale',
    propertyType: 'apartment',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    relationship: 'owner',
  } as const;
  const cases: Array<[keyof UpdateListingRequest, string | string[], string]> = [
    ['landmark', 'Opp. temple, call 98450 12345', 'LANDMARK_HAS_CONTACT_DETAILS'],
    ['directions', 'Ask for rahul at gmail dot com', 'DIRECTIONS_HAS_CONTACT_DETAILS'],
    ['projectName', 'Green Acres 98450/12345', 'PROJECT_NAME_HAS_CONTACT_DETAILS'],
    ['towerName', 'Tower t.me/rahul99', 'TOWER_NAME_HAS_CONTACT_DETAILS'],
    ['subLocality', '\u096F\u096E\u096A\u096B\u0966\u0967\u0968\u0969\u096A\u096B', 'SUB_LOCALITY_HAS_CONTACT_DETAILS'],
    ['localityPublic', 'Vidyanagar 9845O12345', 'LOCALITY_PUBLIC_HAS_CONTACT_DETAILS'],
    ['city', 'Hubballi wa.me/919845012345', 'CITY_HAS_CONTACT_DETAILS'],
    ['pgName', 'Sai PG, insta: @saipg', 'PG_NAME_HAS_CONTACT_DETAILS'],
    ['reraNumber', 'P9845012345', 'RERA_NUMBER_HAS_CONTACT_DETAILS'],
    ['idealFor', ['Clinic', 'Call 98450 12345'], 'IDEAL_FOR_HAS_CONTACT_DETAILS'],
    ['currentBusiness', ['Bakery owner@example.com'], 'CURRENT_BUSINESS_HAS_CONTACT_DETAILS'],
  ];
  for (const [field, value, code] of cases) {
    await assert.rejects(estate.submit({ ...base, [field]: value }, poster), { code }, `submit ${field}`);
    await assert.rejects(estate.update(listing.id, poster, { [field]: value }), { code }, `update ${field}`);
  }
  await assert.rejects(
    estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner', city: 'Hubballi 9845012345' }, poster),
    { code: 'CITY_HAS_CONTACT_DETAILS' },
  );

  // Text saved before the rule is caught on publish, whichever field it is in.
  const draft = await estate.startDraft({ purpose: 'rent', propertyType: 'apartment', relationship: 'owner' }, poster);
  await pg.query(
    `update estate.listings set title = '2 BHK', locality_public = 'Vidyanagar', city = 'Hubballi',
       state = 'Karnataka', landmark = 'Call 98450 12345' where id = $1`,
    [draft.id],
  );
  await assert.rejects(estate.publish(draft.id, poster), { code: 'LANDMARK_HAS_CONTACT_DETAILS' });

  // A RERA number, a landmark and a project name with ordinary numbers pass.
  await estate.update(listing.id, poster, {
    reraNumber: 'PRM/KA/RERA/1251/309/PR/171015/000123',
    landmark: 'Opp. Sri Ganesh temple, 2nd cross',
    projectName: 'Sai Residency Phase 2',
  });
});

test('a YouTube link is stored in one form, shown publicly and to moderators, and null clears it', async () => {
  const { poster, estate, listing } = await setup();

  await estate.update(listing.id, poster, { videoUrl: 'http://youtu.be/dQw4w9WgXcQ' });
  assert.equal(
    (await estate.findPublic(listing.listingCode)).videoUrl,
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  );
  assert.equal(
    (await estate.moderationQueue()).find((item) => item.id === listing.id)?.videoUrl,
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  );

  await assert.rejects(estate.update(listing.id, poster, { videoUrl: 'https://vimeo.com/1' }), {
    code: 'VIDEO_URL_INVALID',
    message: 'Paste a YouTube link.',
  });

  await estate.update(listing.id, poster, { videoUrl: null });
  assert.equal((await estate.findPublic(listing.listingCode)).videoUrl, null);
});
