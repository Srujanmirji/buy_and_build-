import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository, type ListingDetails } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/** A rental's house rules: stored as the owner set them, and searchable. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000400') returning id`);
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (title: string, rules: ListingDetails = {}) =>
    estate.submit(
      {
        title,
        purpose: 'rent',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        monthlyRentPaise: 15_000_00,
        ...rules,
      } as never,
      rows[0]!.id,
    );
  const titles = async (filters: Parameters<EstateService['search']>[0]) =>
    (await estate.search({ city: 'Hubballi', ...filters })).items.map((item) => item.title).sort();
  return { estate, post, titles };
}

test('the house rules reach the public listing as the owner set them', async () => {
  const { estate, post } = await setup();
  const listing = await post('Family flat', {
    preferredTenants: ['family', 'company'],
    nonVegAllowed: false,
    petsAllowed: true,
    isMaintenanceIncluded: true,
    waterSupply: 'both',
    hasGatedSecurity: true,
    lockInMonths: 11,
    noticeMonths: 1,
  });

  assert.deepEqual(
    (({ preferredTenants, nonVegAllowed, petsAllowed, isMaintenanceIncluded, waterSupply, hasGatedSecurity, lockInMonths, noticeMonths }) => ({
      preferredTenants, nonVegAllowed, petsAllowed, isMaintenanceIncluded, waterSupply, hasGatedSecurity, lockInMonths, noticeMonths,
    }))(await estate.findPublic(listing.listingCode)),
    {
      preferredTenants: ['family', 'company'],
      nonVegAllowed: false,
      petsAllowed: true,
      isMaintenanceIncluded: true,
      waterSupply: 'both',
      hasGatedSecurity: true,
      lockInMonths: 11,
      noticeMonths: 1,
    },
  );
});

test('an unanswered rule stays unanswered, not "no"', async () => {
  const { estate, post } = await setup();
  const listing = await post('Plain flat');
  const found = await estate.findPublic(listing.listingCode);

  assert.deepEqual(found.preferredTenants, []);
  assert.equal(found.petsAllowed, null);
  assert.equal(found.nonVegAllowed, null);
});

test('a tenant search finds listings open to them, and listings open to anyone', async () => {
  const { post, titles } = await setup();
  await post('Families only', { preferredTenants: ['family'] });
  await post('Bachelors welcome', { preferredTenants: ['bachelor_men', 'bachelor_women'] });
  await post('Anyone');

  assert.deepEqual(await titles({ tenant: 'bachelor_men' }), ['Anyone', 'Bachelors welcome']);
  assert.deepEqual(await titles({ tenant: 'family' }), ['Anyone', 'Families only']);
});

test('pets and non-veg filters keep only a clear yes', async () => {
  const { post, titles } = await setup();
  await post('Pets yes, non-veg yes', { petsAllowed: true, nonVegAllowed: true });
  await post('Pets no', { petsAllowed: false, nonVegAllowed: true });
  await post('Not said');

  assert.deepEqual(await titles({ pets: true }), ['Pets yes, non-veg yes']);
  assert.deepEqual(await titles({ nonVeg: true }), ['Pets no', 'Pets yes, non-veg yes']);
});
