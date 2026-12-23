import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotFoundError } from '../../../platform/http/app-error.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * "Similar properties" on a listing page: what a buyer looking at this one
 * would look at next. Against real migrations, because the ranking is SQL.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

type Overrides = Partial<{
  title: string;
  purpose: 'sale' | 'rent';
  propertyType: 'apartment' | 'villa' | 'plot';
  localityPublic: string;
  city: string;
  bedrooms: number;
  salePricePaise: number;
  monthlyRentPaise: number;
}>;

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000300') returning id`,
  );
  const poster = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));

  const post = (overrides: Overrides) => {
    const purpose = overrides.purpose ?? 'sale';
    return estate.submit(
      {
        title: 'A flat',
        purpose,
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        ...(purpose === 'sale' ? { salePricePaise: 60_00_000_00 } : { monthlyRentPaise: 15_000_00 }),
        ...overrides,
      },
      poster,
    );
  };

  const similarTitles = async (listingCode: string) =>
    (await estate.similar(listingCode)).items.map((item) => item.title);

  const setStatus = (listingId: string, status: string) =>
    pg.query('update estate.listings set status = $1 where id = $2', [status, listingId]);

  return { post, similarTitles, setStatus, estate };
}

test('ranks the same locality first, then the same kind, then the nearest price', async () => {
  const { post, similarTitles } = await setup();
  const subject = await post({ title: 'Subject', bedrooms: 2, salePricePaise: 60_00_000_00 });
  await post({ title: 'Other locality, same kind', localityPublic: 'Gokul Road', bedrooms: 2 });
  await post({ title: 'Same locality, a villa', propertyType: 'villa' });
  await post({ title: 'Same locality, close price', bedrooms: 2, salePricePaise: 62_00_000_00 });
  await post({ title: 'Same locality, far price', bedrooms: 2, salePricePaise: 1_50_00_000_00 });

  assert.deepEqual(await similarTitles(subject.listingCode), [
    'Same locality, close price',
    'Same locality, far price',
    'Same locality, a villa',
    'Other locality, same kind',
  ]);
});

test('never the listing itself, another city, or the other purpose', async () => {
  const { post, similarTitles } = await setup();
  const subject = await post({ title: 'Subject' });
  await post({ title: 'In Dharwad', city: 'Dharwad' });
  await post({ title: 'For rent', purpose: 'rent' });

  assert.deepEqual(await similarTitles(subject.listingCode), []);
});

test('only live listings are suggested', async () => {
  const { post, similarTitles, setStatus } = await setup();
  const subject = await post({ title: 'Subject' });
  const sold = await post({ title: 'Sold' });
  await post({ title: 'Live' });
  await setStatus(sold.id, 'unavailable');

  assert.deepEqual(await similarTitles(subject.listingCode), ['Live']);
});

test('a sold listing still gets suggestions, so its page has somewhere to go', async () => {
  const { post, similarTitles, setStatus } = await setup();
  const subject = await post({ title: 'Subject' });
  await post({ title: 'Live' });
  await setStatus(subject.id, 'unavailable');

  assert.deepEqual(await similarTitles(subject.listingCode), ['Live']);
});

test('at most six', async () => {
  const { post, similarTitles } = await setup();
  const subject = await post({ title: 'Subject' });
  for (let n = 0; n < 8; n += 1) await post({ title: `Flat ${n}` });

  assert.equal((await similarTitles(subject.listingCode)).length, 6);
});

test('an unknown or hidden listing is a 404', async () => {
  const { post, estate, setStatus } = await setup();
  const hidden = await post({ title: 'Hidden' });
  await setStatus(hidden.id, 'rejected');

  await assert.rejects(estate.similar('PROP-NOT-REAL'), NotFoundError);
  await assert.rejects(estate.similar(hidden.listingCode), NotFoundError);
});

test('a city stored under its everyday name and one stored under an older spelling are the same city', async () => {
  const { similarTitles, post } = await setup();
  const subject = await post({ title: 'Named by city', city: 'Bengaluru' });
  await post({ title: 'Named by district', city: 'Bengaluru Urban' });
  await post({ title: 'Elsewhere', city: 'Pune' });

  assert.deepEqual(await similarTitles(subject.listingCode), ['Named by district']);
});
