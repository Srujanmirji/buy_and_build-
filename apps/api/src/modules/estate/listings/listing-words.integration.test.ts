import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';

/** Abusive words are refused wherever a poster's listing text is saved or published. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const owner = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000950') returning id`,
    )
  ).rows[0]!.id;
  return { pg, owner, estate: new EstateService(new EstateRepository(db as never)) };
}

const COMPLETE = {
  title: 'Two bedroom flat near the park',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  monthlyRentPaise: 18_000_00,
};
const KIND = { purpose: 'rent', propertyType: 'apartment', relationship: 'owner' };
const refused = (field: RegExp) => ({ code: 'TEXT_NOT_ALLOWED', detail: field });

test('posting at once and starting a draft refuse abusive words, naming the field', async () => {
  const { owner, estate } = await setup();

  await assert.rejects(
    estate.submit(
      { ...COMPLETE, ...KIND, description: 'No bullshit, direct from owner' } as never,
      owner,
    ),
    refused(/description/),
  );
  await assert.rejects(
    estate.startDraft({ ...KIND, city: 'porn' } as never, owner),
    refused(/city/),
  );
  assert.equal(await estate.countMine(owner), 0);
});

test('an edit refuses abusive words, in a field or in a list', async () => {
  const { owner, estate } = await setup();
  const listing = await estate.submit({ ...COMPLETE, ...KIND } as never, owner);
  const shop = await estate.submit(
    { ...COMPLETE, ...KIND, propertyType: 'commercial_shop' } as never,
    owner,
  );

  await assert.rejects(
    estate.update(listing.id, owner, { title: 'Fucking good flat' } as never),
    refused(/title/),
  );
  await assert.rejects(
    estate.update(shop.id, owner, { idealFor: ['Bakery', 'porn'] } as never),
    refused(/ideal for/),
  );
  assert.equal((await estate.findPublic(listing.listingCode)).title, COMPLETE.title);
});

test('publishing checks text a draft already holds', async () => {
  const { pg, owner, estate } = await setup();
  const draft = await estate.startDraft(KIND as never, owner);
  await estate.update(draft.id, owner, COMPLETE as never);
  // Saved before the filter existed.
  await pg.query(`update estate.listings set description = 'shit landlord' where id = $1`, [
    draft.id,
  ]);

  await assert.rejects(estate.publish(draft.id, owner), refused(/description/));
});
