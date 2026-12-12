import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/**
 * R1: an under-construction sale names its project's RERA registration
 * number. A rental can't carry one; a ready sale may (resale in a registered
 * project).
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');

const track = closeAfterEach();

const RENTAL = { purpose: 'rent', salePricePaise: undefined, monthlyRentPaise: 18_000_00 };
const BUILDING = { possessionStatus: 'under_construction' };

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000610') returning id`);
  const owner = rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const post = (details: Record<string, unknown> = {}) =>
    estate.submit(
      {
        title: 'A home',
        purpose: 'sale',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        salePricePaise: 60_00_000_00,
        ...details,
      } as never,
      owner,
    );
  const edit = (listingId: string, patch: Record<string, unknown>) => estate.update(listingId, owner, patch as never);
  return { pg, estate, owner, post, edit };
}

test('an under-construction sale needs a RERA number; a ready sale and a rental do not', async () => {
  const { post } = await setup();

  await assert.rejects(post(BUILDING), { code: 'RERA_REQUIRED' });
  await assert.rejects(post({ ...BUILDING, reraNumber: '   ' }), { code: 'RERA_REQUIRED' });
  await post({ possessionStatus: 'ready' });
  await post();
  await post(RENTAL);
});

test('a rental cannot carry a RERA number', async () => {
  const { post } = await setup();

  await assert.rejects(post({ ...RENTAL, reraNumber: 'PRM/KA/RERA/1251' }), { code: 'RERA_FOR_SALE_ONLY' });
});

test('a ready sale may carry one: resale in a registered project', async () => {
  const { post } = await setup();

  const listing = await post({ possessionStatus: 'ready', reraNumber: 'PRM/KA/RERA/1251' });

  assert.equal(listing.reraNumber, 'PRM/KA/RERA/1251');
});

test('the number is stored trimmed and upper-cased, and over 60 characters is refused', async () => {
  const { pg, post } = await setup();

  const listing = await post({ ...BUILDING, reraNumber: '  prm/ka/rera/1251/446/pr/171014/000287  ' });

  assert.equal(listing.reraNumber, 'PRM/KA/RERA/1251/446/PR/171014/000287');
  const { rows } = await pg.query<{ rera_number: string }>(`select rera_number from estate.listings where id = $1`, [listing.id]);
  assert.equal(rows[0]!.rera_number, 'PRM/KA/RERA/1251/446/PR/171014/000287');
  await assert.rejects(post({ ...BUILDING, reraNumber: 'A'.repeat(61) }), { code: 'RERA_TOO_LONG' });
  // Sixty after trimming is fine.
  await post({ ...BUILDING, reraNumber: ` ${'A'.repeat(60)} ` });
});

test('an edit to under construction on a sale with no number is refused', async () => {
  const { post, edit } = await setup();
  const listing = await post({ possessionStatus: 'ready' });

  await assert.rejects(edit(listing.id, BUILDING), { code: 'RERA_REQUIRED' });
  const fixed = await edit(listing.id, { ...BUILDING, reraNumber: 'prm/ka/rera/9' });
  assert.equal(fixed.reraNumber, 'PRM/KA/RERA/9');
  assert.equal(fixed.possessionStatus, 'under_construction');
});

test('clearing the number of an under-construction sale is refused, however it is sent', async () => {
  const { post, edit } = await setup();
  const listing = await post({ ...BUILDING, reraNumber: 'PRM/KA/RERA/1' });

  for (const reraNumber of [null, '', '   ']) {
    await assert.rejects(edit(listing.id, { reraNumber }), { code: 'RERA_REQUIRED' });
  }
});

test('a ready sale can clear its number, and a rental edit cannot add one', async () => {
  const { post, edit } = await setup();
  const sale = await post({ possessionStatus: 'ready', reraNumber: 'PRM/KA/RERA/1' });
  const rental = await post(RENTAL);

  assert.equal((await edit(sale.id, { reraNumber: '  ' })).reraNumber, null);
  await assert.rejects(edit(rental.id, { reraNumber: 'PRM/KA/RERA/1' }), { code: 'RERA_FOR_SALE_ONLY' });
});

test('an edit that leaves possession and the number alone passes on an older listing without one', async () => {
  const { pg, post, edit } = await setup();
  const listing = await post({ possessionStatus: 'ready' });
  // Listed before R1, when nothing asked for the number.
  await pg.query(`update estate.listings set possession_status = 'under_construction' where id = $1`, [listing.id]);

  const edited = await edit(listing.id, { title: 'A home near the park' });

  assert.equal(edited.title, 'A home near the park');
  assert.equal(edited.reraNumber, null);
});

test('a draft may wait for the number, but is not published without it', async () => {
  const { estate, owner, edit } = await setup();
  const draft = await estate.startDraft({ purpose: 'sale', propertyType: 'apartment', relationship: 'owner' } as never, owner);
  await edit(draft.id, {
    title: 'A home',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    salePricePaise: 60_00_000_00,
    ...BUILDING,
  });

  await assert.rejects(estate.publish(draft.id, owner), { code: 'RERA_REQUIRED' });
  await edit(draft.id, { reraNumber: 'PRM/KA/RERA/7' });
  assert.equal((await estate.publish(draft.id, owner)).status, 'published');
});

test('the owner and the public both read the number back', async () => {
  const { estate, owner, post } = await setup();
  const listing = await post({ ...BUILDING, reraNumber: 'PRM/KA/RERA/1251' });

  const [mine] = await estate.listMine(owner);
  assert.equal(mine!.possessionStatus, 'under_construction');
  assert.equal(mine!.reraNumber, 'PRM/KA/RERA/1251');
  assert.equal((await estate.findPublic(listing.listingCode)).reraNumber, 'PRM/KA/RERA/1251');
  const { items } = await estate.search({} as never);
  assert.equal(items.find((item) => item.id === listing.id)?.reraNumber, 'PRM/KA/RERA/1251');
});
