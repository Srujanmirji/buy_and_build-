import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { TradesRepository } from './trades.repository.js';
import { TradesService } from './trades.service.js';

/**
 * Paging through the trade directory, against real migrations and Postgres.
 * Ordering and offsets are SQL; only SQL can show a page repeating a row.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

async function setup(count: number) {
  const pg = new PGlite({ extensions: { pg_trgm } });
  await migrate(drizzle(pg), { migrationsFolder });

  // One owner each: the directory allows one business per person per trade.
  for (let index = 0; index < count; index += 1) {
    const { rows } = await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ($1) returning id`,
      [`+91980000${String(index).padStart(4, '0')}`],
    );
    // Every one rated the same, so only the tie-break decides the order.
    const provider = await pg.query<{ id: string }>(
      `insert into trades.providers
         (listing_code, posted_by_user_id, status, business_name, category, locality, city,
          rating_sum, rating_count, published_at)
       values ($1, $2, 'published', $3, 'plumbers', 'Vidyanagar', 'Hubballi', 8, 2, now())
       returning id`,
      [`SRV-2026-${String(index).padStart(6, '0')}`, rows[0]!.id, `Plumber ${index}`],
    );
    await pg.query(
      `insert into trades.service_offerings
        (provider_id, service_id, title, price_paise, unit, inclusions, pincodes)
       values ($1, 'plumbers', 'Inspection', $2, 'visit', 'Inspection', array['580023'])`,
      [provider.rows[0]!.id, (index + 1) * 10_000],
    );
  }

  return new TradesService(new TradesRepository(drizzle(pg) as never));
}

test('pages of the directory never repeat or skip a business', async () => {
  const trades = await setup(5);
  const seen: string[] = [];

  for (let offset = 0; offset < 5; offset += 2) {
    const page = await trades.search({ category: 'plumbers', limit: 2, offset });
    assert.equal(page.total, 5, 'the total is the whole directory, on every page');
    seen.push(...page.items.map((item) => item.listingCode));
  }

  assert.equal(seen.length, 5);
  assert.equal(new Set(seen).size, 5, 'no business appears on two pages');
});

test('an offset past the end is an empty page, not an error', async () => {
  const trades = await setup(2);
  const page = await trades.search({ category: 'plumbers', offset: 50 });

  assert.deepEqual(page.items, []);
  assert.equal(page.total, 2);
});

test('no limit a caller can send returns the whole directory', async () => {
  const trades = await setup(62);
  const pageOf = async (limit?: number) => (await trades.search({ limit })).items.length;

  for (const unusable of [undefined, -1, 0, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(await pageOf(unusable), 24, `limit ${unusable}`);
  }
  assert.equal(await pageOf(1), 1);
  assert.equal(await pageOf(1000), 60);
});

test('legacy trade filters match canonical provider categories', async () => {
  const trades = await setup(2);
  assert.equal((await trades.search({ category: 'plumbing_contractors' })).total, 2);
  assert.equal((await trades.search({ category: 'plumbers,plumbing_contractors' })).total, 2);
});

test('new trades are registerable and specific cleaning filters match active offerings', async () => {
  const pg = new PGlite({ extensions: { pg_trgm } });
  try {
    const db = drizzle(pg);
    await migrate(db, { migrationsFolder });
    const store = new TradesRepository(db as never);
    const trades = new TradesService(store);
    const owner = (
      await pg.query<{ id: string }>(
        "insert into identity.users(phone) values ('+919800009999') returning id",
      )
    ).rows[0]!.id;
    await pg.query(
      "insert into geo.pincodes (pincode, district, state) values ('580031', 'Dharwad', 'Karnataka')",
    );
    const base = {
      businessName: 'Local specialist',
      city: 'Hubballi',
      pincode: '580031',
      locality: 'Vidyanagar',
      experienceYears: 1,
      projectsCompleted: 0,
    };
    for (const category of [
      'earthing_installation',
      'earthing_testing',
      'chemical_earthing',
      'lightning_protection',
      'demolition',
      'excavator_services',
      'earthmoving',
      'crane_services',
      'concrete_equipment_hire',
      'compactor_hire',
      'machinery_maintenance',
    ]) {
      const provider = await trades.list({ ...base, category }, owner);
      assert.equal(provider.category, category);
      assert.equal((await trades.search({ category })).total, 1);
    }
    const cleaner = await trades.list({ ...base, category: 'cleaning' }, owner);
    await pg.query(
      "insert into trades.service_offerings(provider_id,service_id,title,price_paise,unit,inclusions,pincodes) values ($1,'clean_tank','Tank package',50000,'visit','Tank cleaning','{}')",
      [cleaner.id],
    );
    assert.equal((await trades.search({ category: 'clean_tank' })).total, 1);
    assert.equal((await trades.search({ category: 'clean_sofa' })).total, 0);
    await pg.query('update trades.service_offerings set is_active=false where provider_id=$1', [
      cleaner.id,
    ]);
    assert.equal((await trades.search({ category: 'clean_tank' })).total, 0);
  } finally {
    await pg.close();
  }
});

test('a business is found under the other sub-services it also does, which must be real categories', async () => {
  const pg = new PGlite({ extensions: { pg_trgm } });
  try {
    const db = drizzle(pg);
    await migrate(db, { migrationsFolder });
    const trades = new TradesService(new TradesRepository(db as never));
    const owner = (
      await pg.query<{ id: string }>(
        "insert into identity.users(phone) values ('+919800009998') returning id",
      )
    ).rows[0]!.id;
    await pg.query(
      "insert into geo.pincodes (pincode, district, state) values ('580031', 'Dharwad', 'Karnataka')",
    );
    const base = {
      businessName: 'Patil Home Repairs',
      city: 'Hubballi',
      locality: 'Vidyanagar',
      pincode: '580031',
    };

    // Sheet1 trades that only migration 0054 adds: registrable as main or extra.
    const listed = await trades.list(
      { ...base, category: 'plumbers', alsoCategories: ['handyman', 'plumbers', 'handyman', 'lock'] },
      owner,
    );
    // Once each, and the main trade is not repeated as an extra.
    assert.deepEqual(listed.alsoCategories, ['handyman', 'lock']);
    assert.equal((await trades.search({ category: 'plumbers' })).total, 1);
    assert.equal((await trades.search({ category: 'handyman' })).total, 1);
    assert.equal((await trades.search({ category: 'lock' })).total, 1);
    assert.equal((await trades.search({ category: 'painting' })).total, 0);

    await assert.rejects(
      trades.list({ ...base, category: 'painting', alsoCategories: ['not_a_trade'] }, owner),
      /active service categories for the other services/,
    );
  } finally {
    await pg.close();
  }
});

test('service menu terms match provider descriptions before pagination and combine with categories', async () => {
  const trades = await setup(3);
  const match = await trades.search({ category: 'plumber_1', limit: 1 });
  assert.equal(match.total, 1);
  assert.equal(match.items[0]?.businessName, 'Plumber 1');
  const combined = await trades.search({ category: 'plumber_1,plumbers', limit: 1 });
  assert.equal(combined.total, 3);
  assert.equal(combined.items.length, 1);
  const missing = await trades.search({ category: 'washing_machine' });
  assert.equal(missing.total, 0);
});

test('service rates filter against the lowest active offering before pagination', async () => {
  const trades = await setup(3);
  const page = await trades.search({ minPricePaise: 20_000, maxPricePaise: 20_000 });

  assert.equal(page.total, 1);
  assert.equal(page.items[0]?.businessName, 'Plumber 1');
});

test('an area narrows the directory to providers in or listed for it', async () => {
  const pg = new PGlite({ extensions: { pg_trgm } });
  await migrate(drizzle(pg), { migrationsFolder });
  await pg.query(
    `insert into geo.pincodes (pincode, district, state, localities)
     values ('580001', 'DHARWAD', 'KARNATAKA', array['Dharwad Saptapur'])`,
  );
  const add = async (code: string, locality: string, pincode: string | null) => {
    const { rows } = await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ($1) returning id`,
      [`+9198111${code.slice(-5)}`],
    );
    await pg.query(
      `insert into trades.providers
         (listing_code, posted_by_user_id, status, business_name, category, locality, city,
          pincode, published_at)
       values ($1, $2, 'published', $1, 'plumbers', $3, 'Dharwad', $4, now())`,
      [code, rows[0]!.id, locality, pincode],
    );
  };
  await add('SRV-2026-000101', 'Saptapur', null); // typed the area themselves
  await add('SRV-2026-000102', 'Near bus stand', '580001'); // pincode covers the area
  await add('SRV-2026-000103', 'Vidyagiri', null); // somewhere else
  const trades = new TradesService(new TradesRepository(drizzle(pg) as never));

  const inSaptapur = await trades.search({ area: 'Dharwad Saptapur' });
  assert.deepEqual(inSaptapur.items.map((item) => item.listingCode).sort(), [
    'SRV-2026-000101',
    'SRV-2026-000102',
  ]);
  assert.equal(inSaptapur.total, 2);
  assert.equal((await trades.search({ area: 'Dharwad Vidyagiri' })).total, 1);
});

test('a minimum rating leaves out lower-rated and unrated providers', async () => {
  const pg = new PGlite({ extensions: { pg_trgm } });
  await migrate(drizzle(pg), { migrationsFolder });
  const add = async (code: string, ratingSum: number, ratingCount: number) => {
    const { rows } = await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ($1) returning id`,
      [`+9198222${code.slice(-5)}`],
    );
    await pg.query(
      `insert into trades.providers
         (listing_code, posted_by_user_id, status, business_name, category, locality, city,
          rating_sum, rating_count, published_at)
       values ($1, $2, 'published', $1, 'plumbers', 'Vidyanagar', 'Hubballi', $3, $4, now())`,
      [code, rows[0]!.id, ratingSum, ratingCount],
    );
  };
  await add('SRV-2026-000201', 9, 2); // 4.5
  await add('SRV-2026-000202', 7, 2); // 3.5
  await add('SRV-2026-000203', 0, 0); // not rated yet
  const trades = new TradesService(new TradesRepository(drizzle(pg) as never));

  const fourUp = await trades.search({ minRating: 4 });
  assert.deepEqual(
    fourUp.items.map((item) => item.listingCode),
    ['SRV-2026-000201'],
  );
  assert.equal((await trades.search({ minRating: 3 })).total, 2);
  assert.equal((await trades.search({})).total, 3);
});

/** One published business per entry, each with its own owner. */
async function setupBusinesses(
  businesses: Array<{ name: string; category: string; also?: string[]; city?: string; pincode?: string; about?: string }>,
) {
  const pg = new PGlite({ extensions: { pg_trgm } });
  await migrate(drizzle(pg), { migrationsFolder });
  await pg.query(
    `insert into geo.pincodes (pincode, district, state) values
       ('580020', 'Dharwad', 'Karnataka'), ('560066', 'Bengaluru Urban', 'Karnataka'),
       ('110001', 'New Delhi', 'Delhi'), ('110092', 'East', 'Delhi'), ('110017', 'South', 'Delhi'),
       ('122001', 'Gurugram', 'Haryana')`,
  );
  for (const [index, business] of businesses.entries()) {
    const { rows } = await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ($1) returning id`,
      [`+91980001${String(index).padStart(4, '0')}`],
    );
    await pg.query(
      `insert into trades.providers
         (listing_code, posted_by_user_id, status, business_name, category, also_categories,
          locality, city, pincode, about, published_at)
       values ($1, $2, 'published', $3, $4, $5, 'Gokul Road', $6, $7, $8, now())`,
      [
        `SRV-2026-${String(index).padStart(6, '0')}`,
        rows[0]!.id,
        business.name,
        business.category,
        business.also ?? [],
        business.city ?? 'Dharwad',
        business.pincode ?? null,
        business.about ?? '',
      ],
    );
  }
  const trades = new TradesService(new TradesRepository(drizzle(pg) as never));
  const names = async (filters: Parameters<TradesService['search']>[0]) =>
    (await trades.search(filters)).items.map((item) => item.businessName).sort();
  return { trades, names };
}

test('typing a trade finds the people who do it, whichever form of the word is used', async () => {
  const { names } = await setupBusinesses([
    { name: 'Prakash Works', category: 'plumbers' },
    { name: 'Colour House', category: 'painting' },
    { name: 'Wood Craft', category: 'carpenters', also: ['painting'] },
    { name: 'Spark', category: 'electricians', about: 'Inverter fitting' },
  ]);

  assert.deepEqual(await names({ q: 'plumber' }), ['Prakash Works']);
  assert.deepEqual(await names({ q: 'Plumbers' }), ['Prakash Works']);
  assert.deepEqual(await names({ q: 'plumbing' }), ['Prakash Works']);
  assert.deepEqual(await names({ q: 'painter' }), ['Colour House', 'Wood Craft']);
  assert.deepEqual(await names({ q: 'carpenter' }), ['Wood Craft']);
  assert.deepEqual(await names({ q: 'electrician' }), ['Spark']);
  assert.deepEqual(await names({ q: 'inverter' }), ['Spark']);
  // A trade and an area together, and the searches that worked before.
  assert.deepEqual(await names({ q: 'plumber gokul road' }), ['Prakash Works']);
  assert.deepEqual(await names({ q: 'prakash' }), ['Prakash Works']);
  assert.deepEqual(await names({ q: 'gokul' }), ['Colour House', 'Prakash Works', 'Spark', 'Wood Craft']);
  assert.deepEqual(await names({ q: 'astrologer' }), []);
  assert.deepEqual(await names({ q: '%' }), []);
});

test('a business is found by its city, its other names and its district, with or without a pincode', async () => {
  const { names, trades } = await setupBusinesses([
    { name: 'No pincode', category: 'plumbers', city: 'Hubballi' },
    { name: 'With pincode', category: 'plumbers', city: 'Hubballi', pincode: '580020' },
    { name: 'Whitefield', category: 'plumbers', city: 'Bengaluru Urban', pincode: '560066' },
    { name: 'Old spelling', category: 'plumbers', city: 'Bangalore' },
  ]);

  assert.deepEqual(await names({ city: 'Dharwad' }), ['No pincode', 'With pincode']);
  assert.deepEqual(await names({ city: 'Hubli' }), ['No pincode', 'With pincode']);
  assert.deepEqual(await names({ city: 'Bengaluru' }), ['Old spelling', 'Whitefield']);
  assert.deepEqual(await names({ city: 'Bengaluru Urban' }), ['Old spelling', 'Whitefield']);
  assert.equal((await names({ city: 'Hubballi, Bangalore' })).length, 4);
  // The group page's counts must agree with the results they lead to.
  assert.deepEqual(await trades.categoryCounts('Bengaluru'), [{ category: 'plumbers', total: 2 }]);
  assert.deepEqual(await trades.categoryCounts('Dharwad'), [{ category: 'plumbers', total: 2 }]);
});

test('a trade and a city typed together find the businesses in that city', async () => {
  const { names } = await setupBusinesses([
    { name: 'No pincode', category: 'plumbers', city: 'Hubballi' },
    // The form fills the city with the pincode's district.
    { name: 'By district', category: 'plumbers', city: 'Dharwad', pincode: '580020' },
    { name: 'Painter', category: 'painting', city: 'Hubballi' },
    { name: 'Elsewhere', category: 'plumbers', city: 'Bengaluru Urban', pincode: '560066' },
  ]);

  for (const q of ['plumber hubballi', 'plumbers in hubballi', 'Plumber near Hubli', 'plumber for dharwad'])
    assert.deepEqual(await names({ q }), ['By district', 'No pincode'], q);
  assert.deepEqual(await names({ q: 'plumber in bangalore' }), ['Elsewhere']);
  assert.deepEqual(await names({ q: 'plumber in pune' }), []);
  // A joining word on its own is still a search, not the whole directory.
  assert.deepEqual(await names({ q: 'near' }), []);
});

test('one district of Delhi finds the whole city, and not the towns around it', async () => {
  const { names } = await setupBusinesses([
    { name: 'Janpath', category: 'plumbers', city: 'New Delhi', pincode: '110001' },
    { name: 'Shakarpur', category: 'plumbers', city: 'East', pincode: '110092' },
    { name: 'Malviya Nagar', category: 'plumbers', city: 'South', pincode: '110017' },
    { name: 'Sector 14', category: 'plumbers', city: 'Gurugram', pincode: '122001' },
  ]);

  const delhi = ['Janpath', 'Malviya Nagar', 'Shakarpur'];
  assert.deepEqual(await names({ city: 'New Delhi' }), delhi);
  assert.deepEqual(await names({ city: 'East' }), delhi);
  assert.deepEqual(await names({ city: 'Gurugram' }), ['Sector 14']);
});
