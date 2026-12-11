import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { OrdersRepository } from './orders.repository.js';

/**
 * A checkout that lands while its buyer's account is being deleted. Deletion
 * locks the user row for update; placing an order takes a share lock on it,
 * so the order waits, then finds the account deleted and is refused, instead
 * of writing the real name and phone onto an order nobody will erase.
 *
 * Only a real server has a second connection to race with, so this needs
 * TEST_DATABASE_URL.
 */
async function setup(t: TestContext) {
  const { db, pool } = await scratchPostgres(t);
  const one = async (statement: string) =>
    (await pool.query<{ id: string }>(statement)).rows[0]!.id;
  const userId = await one(
    `insert into identity.users (phone) values ('+919800000801') returning id`,
  );
  await pool.query(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA')`,
  );
  await pool.query(`insert into catalogue.brands (slug, name) values ('acme', 'Acme')`);
  const skuId = await one(`insert into catalogue.skus (sku_code, name, brand, category, unit)
    values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`);
  const offerId = await one(`insert into catalogue.offers (sku_id, price_paise, stock_qty)
    values ('${skuId}', 40000, 40) returning id`);
  const place = () =>
    new OrdersRepository(db).create({
      userId,
      sellerId: null,
      deliveryName: 'Asha',
      deliveryPhone: '9800000801',
      deliveryPincode: '580020',
      deliveryAddress: 'Dharwad',
      deliverySlot: 'morning',
      subtotalPaise: 40000,
      gstPaise: 0,
      deliveryPaise: 0,
      totalPaise: 40000,
      items: [
        {
          offerId,
          skuId,
          sellerId: null,
          skuCode: 'CEM-1',
          name: 'OPC 53',
          unit: 'bag',
          unitPricePaise: 40000,
          gstRateBp: 0,
          quantity: 1,
          lineSubtotalPaise: 40000,
          lineGstPaise: 0,
          commissionBp: 0,
          commissionPaise: 0,
        },
      ],
    });
  return { pool, userId, place };
}

test(
  'an order placed while the account is being deleted waits, then is refused',
  { skip: needsPostgresServer },
  async (t) => {
    const { pool, userId, place } = await setup(t);
    const deletion = await pool.connect();
    try {
      await deletion.query('begin');
      await deletion.query('select 1 from identity.users where id = $1 for update', [userId]);
      await deletion.query('update identity.users set disabled_at = now() where id = $1', [userId]);

      const placing = place().then(
        () => 'placed',
        (error: Error) => error.message,
      );
      for (let tries = 0; tries < 50; tries += 1) {
        const { rowCount } = await pool.query(
          `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
        );
        if (rowCount) break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await deletion.query('commit');

      assert.match(await placing, /deleted/);
    } finally {
      deletion.release();
    }
    const { rows } = await pool.query('select 1 from orders.orders');
    assert.equal(rows.length, 0);
  },
);
