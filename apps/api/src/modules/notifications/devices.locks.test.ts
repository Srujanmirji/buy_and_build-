import assert from 'node:assert/strict';
import test from 'node:test';

import { sql } from 'drizzle-orm';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { eraseNotificationsAccount } from './account-erasure.js';
import { DevicesRepository } from './devices.repository.js';

/**
 * A phone registers its push token at the moment its account is deleted.
 * Erasure disables the account but keeps the row, so the foreign key alone
 * lets a late registration land after the devices were swept: a live token
 * on a deleted account. Only a real server has a second connection to race
 * with, so this needs TEST_DATABASE_URL.
 */
test(
  'a registration racing account deletion leaves no token on the deleted account',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool } = await scratchPostgres(t);
    const userId = (
      await pool.query<{ id: string }>(`insert into identity.users (phone) values ('+919800000911') returning id`)
    ).rows[0]!.id;
    const devices = new DevicesRepository(db as never);

    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let swept!: () => void;
    const sweptOnce = new Promise<void>((resolve) => (swept = resolve));
    // Account deletion's shape: lock the account, disable it, sweep the devices.
    const erasure = db.transaction(async (tx) => {
      await tx.execute(sql`select 1 from identity.users where id = ${userId} for update`);
      await tx.execute(sql`update identity.users set disabled_at = now() where id = ${userId}`);
      await eraseNotificationsAccount(tx as never, userId);
      swept();
      await gate;
    });
    await sweptOnce;

    const registering = devices.register(userId, 'ExponentPushToken[late-phone]', 'android');
    for (let tries = 0; tries < 50; tries += 1) {
      const waiting = await pool.query(
        `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
      );
      if (waiting.rowCount) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    release();
    await erasure;
    await registering;

    const left = await pool.query(`select 1 from notifications.devices where user_id = $1`, [userId]);
    assert.equal(left.rowCount, 0);
  },
);
