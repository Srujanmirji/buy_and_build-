import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { EstateRepository } from '../estate/listings/listings.repository.js';
import { EstateService } from '../estate/listings/listings.service.js';
import { AdminRepository } from './admin.repository.js';

/**
 * A complaint names a listing by its code, its owner's number in whatever
 * format the caller read it out, or a street and a city. Each has to find it.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const owner = async (phone: string, fullName: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
        [phone, fullName],
      )
    ).rows[0]!.id;

  const estate = new EstateService(new EstateRepository(db as never));
  let minutes = 0;
  const listing = async (
    postedBy: string,
    fields: { title: string; city: string; status?: string },
  ) => {
    const created = await estate.submit(
      {
        title: fields.title,
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: fields.city,
        state: 'Karnataka',
        relationship: 'owner',
        salePricePaise: 4_500_000_000,
        builtUpAreaSqft: 1100,
        totalFloors: 4,
        propertyFloor: 2,
      },
      postedBy,
    );
    // Distinct, increasing creation times: newest first is the order searched.
    minutes += 1;
    await pg.query(
      `update estate.listings set status = $1, created_at = now() + make_interval(mins => $2) where id = $3`,
      [fields.status ?? 'published', minutes, created.id],
    );
    return created;
  };

  return { admin: new AdminRepository(db as never), owner, listing };
}

const codes = (result: { rows: { listingCode: string }[] }) =>
  result.rows.map((row) => row.listingCode);

test('a listing code finds that listing, typed in any case, with spaces or dashes', async () => {
  const { admin, owner, listing } = await setup();
  const asha = await owner('+919845012345', 'Asha Kulkarni');
  const wanted = await listing(asha, { title: '2 BHK near the park', city: 'Hubballi' });
  await listing(asha, { title: 'Plot on the ring road', city: 'Hubballi' });
  const [, year, serial] = wanted.listingCode.split('-');

  for (const typed of [
    wanted.listingCode.toLowerCase(),
    `PROP ${year} ${serial}`,
    `prop-${year} ${serial}`,
    `PROP${year}${serial}`,
  ]) {
    const result = await admin.searchListings({ query: typed, limit: 25, offset: 0 });
    assert.deepEqual(codes(result), [wanted.listingCode], typed);
    assert.equal(result.hasMore, false);
  }
});

test("an owner's number finds every listing of theirs, however it was written", async () => {
  const { admin, owner, listing } = await setup();
  const asha = await owner('+919845012345', 'Asha Kulkarni');
  const ravi = await owner('+919845099999', 'Ravi Patil');
  const first = await listing(asha, { title: 'First flat', city: 'Hubballi' });
  const second = await listing(asha, { title: 'Second flat', city: 'Dharwad', status: 'paused' });
  await listing(ravi, { title: 'Not hers', city: 'Hubballi' });

  for (const typed of [
    '9845012345',
    '98450 12345',
    '+91 98450-12345',
    '919845012345',
    '09845012345',
    '0091 98450 12345',
  ]) {
    const result = await admin.searchListings({ query: typed, limit: 25, offset: 0 });
    assert.deepEqual(codes(result), [second.listingCode, first.listingCode], typed);
  }

  const [row] = (await admin.searchListings({ query: '9845012345', limit: 1, offset: 0 })).rows;
  assert.deepEqual(row?.owner, { id: asha, fullName: 'Asha Kulkarni', phone: '+919845012345' });
});

test('anything else matches the title or the owner name, ignoring case', async () => {
  const { admin, owner, listing } = await setup();
  const asha = await owner('+919845012345', 'Asha Kulkarni');
  const ravi = await owner('+919845099999', 'Ravi Patil');
  const byTitle = await listing(ravi, {
    title: 'Corner house in KULKARNI nagar',
    city: 'Hubballi',
  });
  const byName = await listing(asha, { title: '2 BHK near the park', city: 'Hubballi' });
  await listing(ravi, { title: 'Plot on the ring road', city: 'Hubballi' });

  const result = await admin.searchListings({ query: 'kulkarni', limit: 25, offset: 0 });

  assert.deepEqual(codes(result), [byName.listingCode, byTitle.listingCode]);
});

test('a percent sign or underscore is searched for, not treated as a wildcard', async () => {
  const { admin, owner, listing } = await setup();
  const asha = await owner('+919845012345', 'Asha Kulkarni');
  await listing(asha, { title: '2 BHK near the park', city: 'Hubballi' });

  for (const typed of ['%', '_', '2%park']) {
    const result = await admin.searchListings({ query: typed, limit: 25, offset: 0 });
    assert.deepEqual(codes(result), [], typed);
  }
});

test('city and status narrow the list, in any status the listing is in', async () => {
  const { admin, owner, listing } = await setup();
  const asha = await owner('+919845012345', 'Asha Kulkarni');
  const live = await listing(asha, { title: 'Live in Hubballi', city: 'Hubballi' });
  const down = await listing(asha, {
    title: 'Down in Hubballi',
    city: 'Hubballi',
    status: 'rejected',
  });
  await listing(asha, { title: 'Live in Dharwad', city: 'Dharwad' });

  const inCity = await admin.searchListings({ city: 'hubballi', limit: 25, offset: 0 });
  assert.deepEqual(codes(inCity), [down.listingCode, live.listingCode]);

  const liveOnly = await admin.searchListings({
    city: 'Hubballi',
    status: 'published',
    limit: 25,
    offset: 0,
  });
  assert.deepEqual(codes(liveOnly), [live.listingCode]);
  assert.equal(liveOnly.rows[0]?.status, 'published');
});

test('pages follow one another with nothing repeated or skipped', async () => {
  const { admin, owner, listing } = await setup();
  const asha = await owner('+919845012345', 'Asha Kulkarni');
  const made = [];
  for (const title of ['One', 'Two', 'Three', 'Four', 'Five']) {
    made.push((await listing(asha, { title, city: 'Hubballi' })).listingCode);
  }
  const newestFirst = [...made].reverse();

  const first = await admin.searchListings({ limit: 2, offset: 0 });
  const second = await admin.searchListings({ limit: 2, offset: 2 });
  const last = await admin.searchListings({ limit: 2, offset: 4 });

  assert.deepEqual([codes(first), first.hasMore], [newestFirst.slice(0, 2), true]);
  assert.deepEqual([codes(second), second.hasMore], [newestFirst.slice(2, 4), true]);
  assert.deepEqual([codes(last), last.hasMore], [newestFirst.slice(4), false]);
});

test('an account is found by its number in any form it is read out or pasted', async () => {
  const { admin, owner } = await setup();
  await owner('+919845012345', 'Asha Kulkarni');
  await owner('+919900000000', 'Someone Else');

  for (const query of [
    '9845012345',
    '+919845012345',
    '98450 12345',
    '09845012345',
    '+91 98450 12345',
    '0091 98450-12345',
    '(98450) 12345',
    '98450',
    // A digit short, or still being typed.
    '+91 98450 123',
    '+91984501234',
    '9198450123',
    '+91 (98450) 123',
  ]) {
    assert.deepEqual(
      (await admin.listUsers({ query })).map((user) => user.fullName),
      ['Asha Kulkarni'],
      query,
    );
  }
});
