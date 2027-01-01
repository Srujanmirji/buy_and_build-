import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { MaterialEnquiriesService } from './material-enquiries.service.js';
import { OrdersRepository } from './orders.repository.js';

/**
 * Two sends by one buyer at the same moment. Nothing in the table stops a
 * repeat, so the lock on the buyer's row is what keeps one product from being
 * sent twice and a day's limit from being passed. Only a real server has a
 * second connection to race with, so this needs TEST_DATABASE_URL.
 */
const HERE = '580020';

async function setup(t: TestContext) {
  const { db, pool } = await scratchPostgres(t);
  const one = async (statement: string, params: unknown[] = []) =>
    (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;

  await pool.query(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );
  await pool.query(
    `insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`,
  );
  const skuId = await one(`insert into catalogue.skus (sku_code, name, brand, category, unit)
    values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`);

  let phone = 9800000720;
  const user = () => {
    phone += 1;
    return one(`insert into identity.users (phone) values ($1) returning id`, [`+91${phone}`]);
  };
  const shop = async () => {
    const userId = await user();
    const application = await one(
      `insert into identity.seller_applications (user_id, reference_number) values ($1, $2) returning id`,
      [userId, `BNB-SELLER-${phone}`],
    );
    const id = await one(
      `insert into identity.sellers (user_id, application_id, business_name, gstin, commission_bp, status)
       values ($1, $2, 'Traders', '29ABCDE1234F1Z5', 250, 'active') returning id`,
      [userId, application],
    );
    await pool.query(`insert into identity.seller_pincodes (seller_id, pincode) values ($1, $2)`, [
      id,
      HERE,
    ]);
    await pool.query(
      `insert into catalogue.offers (sku_id, seller_id, price_paise) values ($1, $2, 40000)`,
      [skuId, id],
    );
    return id;
  };

  const buyer = await user();
  const enquiries = new MaterialEnquiriesService(
    new OrdersRepository(db as never),
    new NotificationsService(new NotificationsRepository()),
  );
  const list = (sellerIds: string[]) =>
    enquiries.sendList(buyer, { pincode: HERE, sellerIds, items: [{ skuCode: 'CEM-1' }] });
  const single = (sellerIds: string[]) =>
    enquiries.send(buyer, { pincode: HERE, sellerIds, skuCode: 'CEM-1' });

  /** Starts every send while the buyer's row is held, so they are all in flight together. */
  async function together<T>(sends: (() => Promise<T>)[]) {
    const holder = await pool.connect();
    await holder.query('begin');
    await holder.query(`select 1 from identity.users where id = $1 for update`, [buyer]);
    const results = Promise.allSettled(sends.map((send) => send()));
    // Generous under a loaded test run.
    let waiting = 0;
    for (let tries = 0; tries < 250 && waiting < sends.length; tries += 1) {
      const { rowCount } = await pool.query(
        `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
      );
      waiting = rowCount ?? 0;
      if (waiting < sends.length) await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await holder.query('commit');
    holder.release();
    assert.equal(waiting, sends.length, 'both sends waited for the buyer’s row');
    return results;
  }

  const counts = async () =>
    (
      await pool.query<{ enquiries: number; notices: number }>(
        `select (select count(*)::int from orders.material_enquiries) as enquiries,
                (select count(*)::int from notifications.notifications) as notices`,
      )
    ).rows[0];

  return { pool, buyer, shop, list, single, together, counts };
}

test(
  'the same enquiry sent twice at once reaches the shop once',
  { skip: needsPostgresServer },
  async (t) => {
    const { shop, single, together, counts } = await setup(t);
    const sellerId = await shop();

    const results = await together([() => single([sellerId]), () => single([sellerId])]);

    assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
    const refused = results.find((result) => result.status === 'rejected');
    assert.equal((refused?.reason as { code?: string }).code, 'ENQUIRY_ALREADY_SENT');
    assert.deepEqual(await counts(), { enquiries: 1, notices: 1 });
  },
);

test(
  'the same list sent twice at once reaches the shop once',
  { skip: needsPostgresServer },
  async (t) => {
    const { shop, list, together, counts } = await setup(t);
    const sellerId = await shop();

    const results = await together([() => list([sellerId]), () => list([sellerId])]);

    const shops = results.map((result) => {
      assert.equal(result.status, 'fulfilled');
      return result.value.shops[0]!;
    });
    assert.deepEqual(
      shops.map((answer) => [answer.sent.length, answer.alreadyAsked.length]).sort(),
      [
        [0, 1],
        [1, 0],
      ],
    );
    assert.deepEqual(await counts(), { enquiries: 1, notices: 1 });
  },
);

test(
  'two different sends at once cannot pass the day’s limit together',
  { skip: needsPostgresServer },
  async (t) => {
    const { pool, buyer, shop, list, together, counts } = await setup(t);
    const [used, first, second] = [await shop(), await shop(), await shop()];
    for (let index = 1; index <= 19; index += 1) {
      await pool.query(
        `insert into orders.material_enquiries (user_id, seller_id, sku_code, pincode, created_at)
       values ($1, $2, $3, $4, now() - make_interval(mins => $5))`,
        [buyer, used, `EARLIER-${index}`, HERE, index],
      );
    }

    const results = await together([() => list([first!]), () => list([second!])]);

    assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
    const refused = results.find((result) => result.status === 'rejected');
    assert.equal((refused?.reason as { code?: string }).code, 'ENQUIRY_DAILY_LIMIT');
    assert.deepEqual(await counts(), { enquiries: 20, notices: 1 });
  },
);
