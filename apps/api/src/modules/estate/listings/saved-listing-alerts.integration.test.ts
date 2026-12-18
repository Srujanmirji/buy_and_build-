import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { EstateRepository } from './listings.repository.js';
import { EstateService } from './listings.service.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';

/** Buyers who saved a listing hear when it is sold or rented, and when its price drops. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../../db/migrations');
const track = closeAfterEach();

async function setup(options: { failing?: boolean } = {}) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000900;
  const user = async () =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [`+91${(phone += 1)}`]))
      .rows[0]!.id;
  const owner = await user();
  const blockedBuyer = await user();
  const buyers = [await user(), await user()];

  const notifications = new NotificationsService(new NotificationsRepository());
  if (options.failing) notifications.recordMany = async () => Promise.reject(new Error('inbox is down'));
  const warnings: string[] = [];
  const estate = new EstateService(
    new EstateRepository(db as never),
    undefined,
    notifications,
    undefined,
    undefined,
    async (ownerId) => (ownerId === owner ? [blockedBuyer] : []),
    { warn: (_fields: unknown, message?: string) => void warnings.push(message ?? '') },
  );

  const post = async (purpose: 'sale' | 'rent' = 'sale') => {
    const listing = await estate.submit(
      {
        title: '2 BHK in Vidyanagar',
        purpose,
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        ...(purpose === 'sale' ? { salePricePaise: 4_500_000_000 } : { monthlyRentPaise: 2_500_000, securityDepositPaise: 5_000_000 }),
        builtUpAreaSqft: 1100,
        totalFloors: 4,
        propertyFloor: 2,
      },
      owner,
    );
    await pg.query(`update estate.listings set status = 'published' where id = $1`, [listing.id]);
    // The owner saved it too, and so did a buyer the owner has blocked.
    for (const userId of [owner, blockedBuyer, ...buyers]) {
      await pg.query(`insert into estate.shortlisted_listings (user_id, listing_id) values ($1, $2)`, [userId, listing.id]);
    }
    return listing.id;
  };

  const inbox = async (kind: string) =>
    (
      await pg.query<{ user_id: string; title: string; body: string; link: string }>(
        `select user_id, title, body, link from notifications.notifications where kind = $1 order by user_id`,
        [kind],
      )
    ).rows;

  return { pg, owner, blockedBuyer, buyers, estate, post, inbox, warnings };
}

test('marking a listing sold tells every saver except the owner and blocked buyers', async () => {
  const { estate, owner, buyers, post, inbox } = await setup();
  const id = await post('sale');

  await estate.setAvailability(id, owner, { isAvailable: false });

  const notices = await inbox('saved_listing_unavailable');
  assert.deepEqual(notices.map((n) => n.user_id).sort(), [...buyers].sort());
  assert.equal(notices[0]?.title, 'A property you saved was sold');
  assert.match(notices[0]!.link, /^\/properties\/[A-Za-z0-9-]+$/);
});

test('a rented listing says rented', async () => {
  const { estate, owner, post, inbox } = await setup();
  const id = await post('rent');

  await estate.setAvailability(id, owner, { isAvailable: false });

  assert.equal((await inbox('saved_listing_unavailable'))[0]?.title, 'A property you saved was rented');
});

test('a price drop tells savers once a day, a rise or the same price tells nobody', async () => {
  const { estate, owner, buyers, pg, post, inbox } = await setup();
  const id = await post('sale');

  await estate.update(id, owner, { salePricePaise: 4_500_000_000 });
  await estate.update(id, owner, { salePricePaise: 4_800_000_000 });
  assert.equal((await inbox('saved_listing_price_drop')).length, 0);

  await estate.update(id, owner, { salePricePaise: 4_000_000_000 });
  const first = await inbox('saved_listing_price_drop');
  assert.deepEqual(first.map((n) => n.user_id).sort(), [...buyers].sort());
  assert.match(first[0]!.body, /₹4,00,00,000.*₹4,80,00,000/);

  // Another drop the same day is not another notice.
  await estate.update(id, owner, { salePricePaise: 3_900_000_000 });
  assert.equal((await inbox('saved_listing_price_drop')).length, buyers.length);

  // A day later it is.
  await pg.query(`update estate.shortlisted_listings set price_notified_at = now() - interval '25 hours'`);
  await estate.update(id, owner, { salePricePaise: 3_800_000_000 });
  assert.equal((await inbox('saved_listing_price_drop')).length, buyers.length * 2);
});

test('a failing inbox never fails the owner and rolls back the daily claim', async () => {
  const { estate, owner, pg, post, inbox, warnings } = await setup({ failing: true });
  const id = await post('sale');

  const updated = await estate.update(id, owner, { salePricePaise: 4_000_000_000 });
  const sold = await estate.setAvailability(id, owner, { isAvailable: false });

  assert.equal(updated.salePricePaise, 4_000_000_000);
  assert.equal(sold.status, 'unavailable');
  assert.deepEqual(await inbox('saved_listing_price_drop'), []);
  assert.equal(warnings.length, 2);
  const claimed = await pg.query(
    `select 1 from estate.shortlisted_listings where price_notified_at is not null or unavailable_notified_at is not null`,
  );
  assert.equal(claimed.rows.length, 0);
});

test('toggling sold and back three times tells each saver once a day, not three times', async () => {
  const { estate, owner, buyers, pg, post, inbox } = await setup();
  const id = await post('sale');

  for (let round = 0; round < 3; round += 1) {
    await estate.setAvailability(id, owner, { isAvailable: false });
    await estate.setAvailability(id, owner, { isAvailable: true });
  }
  assert.deepEqual((await inbox('saved_listing_unavailable')).map((n) => n.user_id).sort(), [...buyers].sort());

  // A day later it is another notice.
  await pg.query(`update estate.shortlisted_listings set unavailable_notified_at = now() - interval '25 hours'`);
  await estate.setAvailability(id, owner, { isAvailable: false });
  assert.equal((await inbox('saved_listing_unavailable')).length, buyers.length * 2);
});
