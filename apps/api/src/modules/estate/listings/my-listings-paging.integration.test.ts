import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../../app.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { EstateRepository } from './listings.repository.js';
import { createEstateRouter } from './listings.routes.js';
import { EstateService } from './listings.service.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');
const track = closeAfterEach();

/**
 * My listings used to stop at the newest 100 with nothing to say more existed,
 * so the oldest listing — the one closest to expiry — could not be managed.
 */
test('my listings pages with limit and offset and says how many there are', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const owner = (await pg.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000501') returning id`))
    .rows[0]!.id;
  const estate = new EstateService(new EstateRepository(db as never));
  const titles = ['First flat', 'Second flat', 'Third flat'];
  for (const [index, title] of titles.entries()) {
    const listing = await estate.submit(
      {
        title,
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
    // Distinct, ordered creation times, so "newest first" is not left to chance.
    await pg.query(`update estate.listings set created_at = now() - make_interval(days => $1) where id = $2`, [
      titles.length - index,
      listing.id,
    ]);
  }

  const identity = { requireUser: async () => ({ id: owner }) };
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, createEstateRouter(estate, identity as never)).listen(
    0,
    '127.0.0.1',
  );
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/listings`;
  const read = async (query: string) => {
    const response = await fetch(`${base}/${query}`);
    const body = (await response.json()) as Array<{ title: string }>;
    return { status: response.status, total: response.headers.get('x-total-count'), titles: body.map((l) => l.title) };
  };

  try {
    // An installed app asks with no page and still gets every listing, newest first.
    assert.deepEqual(await read(''), { status: 200, total: '3', titles: ['Third flat', 'Second flat', 'First flat'] });
    assert.deepEqual(await read('?limit=2'), { status: 200, total: '3', titles: ['Third flat', 'Second flat'] });
    assert.deepEqual(await read('?limit=2&offset=2'), { status: 200, total: '3', titles: ['First flat'] });

    for (const bad of ['?limit=0', '?limit=101', '?limit=abc', '?offset=-1']) {
      assert.equal((await fetch(`${base}/${bad}`)).status, 400, bad);
    }
  } finally {
    server.close();
    await once(server, 'close');
  }
});
