import assert from 'node:assert/strict';
import test from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { PushRepository } from './push.repository.js';

/**
 * Two API replicas sweep at once. A claim holds its rows until it commits;
 * the other replica must skip them rather than wait or take them too. Only a
 * real server has a second connection to race with, so this needs
 * TEST_DATABASE_URL.
 */
test(
  'a claim in flight on one connection is skipped by a claim on another',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool } = await scratchPostgres(t);
    const userId = (
      await pool.query<{ id: string }>(
        `insert into identity.users (phone) values ('+919800000912') returning id`,
      )
    ).rows[0]!.id;
    for (let n = 0; n < 6; n += 1) {
      await pool.query(
        `insert into notifications.notifications (user_id, kind, title, body) values ($1, 'order_dispatched', 'On its way', 'BNB-1')`,
        [userId],
      );
    }

    // Replica A: the claim's row locks, held open in a transaction that has not committed.
    const held = await pool.connect();
    try {
      await held.query('begin');
      const first = await held.query<{ id: string }>(
        `select id from notifications.notifications where push_status = 'pending' order by created_at limit 4 for update skip locked`,
      );
      assert.equal(first.rows.length, 4);

      // Replica B claims while A still holds its rows.
      const second = await new PushRepository(db as never).claim(10);

      assert.equal(second.length, 2, 'only the rows A does not hold');
      const taken = new Set(first.rows.map((row) => row.id));
      assert.ok(second.every((row) => !taken.has(row.id)));
    } finally {
      await held.query('rollback');
      held.release();
    }
  },
);
