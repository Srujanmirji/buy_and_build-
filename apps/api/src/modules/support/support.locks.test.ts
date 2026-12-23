import assert from 'node:assert/strict';
import test from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { eraseSupportAccount } from './account-erasure.js';
import { SupportRepository } from './support.repository.js';
import { SupportService } from './support.service.js';

/**
 * Staff answer a ticket while its author deletes their account. Answering
 * writes to both the ticket and, through the notice, the account: taken in the
 * opposite order to the deletion, each waits for the other. Only a real server
 * has a second connection to race with, so this needs TEST_DATABASE_URL.
 */
test(
  'answering a ticket while its author deletes their account does not deadlock, and tells nobody',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool } = await scratchPostgres(t);
    const one = async (statement: string, params: unknown[] = []) =>
      (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
    const author = await one(
      `insert into identity.users (phone) values ('+919800000321') returning id`,
    );
    const admin = await one(
      `insert into identity.users (phone) values ('+919800000322') returning id`,
    );
    const ticket = await one(
      `insert into support.tickets (ticket_code, user_id, name, email, category, message)
       values ('BNB-HELP-LOCK', $1, 'Asha', 'asha@example.in', 'General Query', 'Please help me with this.')
       returning id`,
      [author],
    );
    const service = new SupportService(
      new SupportRepository(db),
      new NotificationsService(new NotificationsRepository()),
    );

    let answering!: Promise<unknown>;
    let waited = false;
    const erasure = db.transaction(async (tx) => {
      // As identity's eraseAccount does before any module's part.
      await tx.execute(`select 1 from identity.users where id = '${author}' for update`);
      answering = service.respond({
        id: ticket,
        status: 'answered',
        note: 'Sorted.',
        adminUserId: admin,
      });
      answering.catch(() => undefined);
      for (let tries = 0; tries < 250 && !waited; tries += 1) {
        const waiting = await pool.query(
          `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
        );
        waited = Boolean(waiting.rowCount);
        if (!waited) await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await eraseSupportAccount(tx, author);
    });

    // `answering` exists only once the erasure has run.
    const [erased] = await Promise.allSettled([erasure]);
    const [answered] = await Promise.allSettled([answering]);
    assert.ok(waited, 'answering should have waited on the account');
    assert.deepEqual([erased.status, answered.status], ['fulfilled', 'fulfilled']);
    const { rows } = await pool.query('select status, user_id from support.tickets');
    assert.deepEqual(rows, [{ status: 'answered', user_id: null }]);
    assert.equal((await pool.query('select 1 from notifications.notifications')).rowCount, 0);
  },
);
