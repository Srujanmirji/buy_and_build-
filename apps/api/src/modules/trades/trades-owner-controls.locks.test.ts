import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { ServicesRepository } from './work/services.repository.js';
import { ServicesService } from './work/services.service.js';

/**
 * Unlisting locks the business, then cancels its jobs. Scheduling a job took
 * the job first, then the business: the opposite order, so the two could
 * deadlock and one of them failed with a 500. Both now take the business
 * first. Only a real server has a second connection to race with.
 */
const DAY = 86_400_000;

test(
  'scheduling a job while its business is being unlisted waits, then is refused, without a deadlock',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool } = await scratchPostgres(t);
    const one = async (statement: string, params: unknown[] = []) =>
      (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
    const customer = await one(
      `insert into identity.users (phone) values ('+919800000911') returning id`,
    );
    const owner = await one(
      `insert into identity.users (phone) values ('+919800000912') returning id`,
    );
    const provider = await one(
      `insert into trades.providers (listing_code, posted_by_user_id, business_name, category, city, locality, status)
       values ('SRV-UNLIST', $1, 'Local repairs', 'plumbers', 'Hubballi', 'Vidyanagar', 'published') returning id`,
      [owner],
    );
    const service = new ServicesService(
      new ServicesRepository(db as never),
      new NotificationsService(new NotificationsRepository()),
    );
    const offering = await service.offering(owner, {
      providerId: provider,
      serviceId: 'plumbers',
      title: 'Tap inspection',
      pricePaise: 15_000,
      unit: 'visit',
      inclusions: 'Inspect and diagnose the tap',
      pincodes: ['580021'],
    });
    const startsAt = new Date(Date.now() + 2 * DAY).toISOString();
    const endsAt = new Date(Date.now() + 2 * DAY + 3_600_000).toISOString();
    const slot = await service.slot(owner, offering.id, { startsAt, endsAt, capacity: 1 });
    const job = await service.book(customer, {
      offeringId: offering.id,
      slotId: slot.id,
      quantity: 1,
      pincode: '580021',
      address: 'House 12, Vidyanagar',
      idempotencyKey: randomUUID(),
    });
    await service.action(owner, job.id, { action: 'accept' });

    // Unlisting, up to the point it holds the business and is about to sweep its jobs.
    const unlisting = await pool.connect();
    await unlisting.query('begin');
    await unlisting.query(`select 1 from trades.providers where id = $1 for update`, [provider]);

    const scheduling = service.action(owner, job.id, { action: 'schedule', startsAt, endsAt }).then(
      () => ({ ok: true as const }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    // Generous under a loaded test run; if scheduling never waits, the race wasn't staged.
    let waited = false;
    for (let tries = 0; tries < 250 && !waited; tries += 1) {
      const waiting = await pool.query(
        `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
      );
      waited = Boolean(waiting.rowCount);
      if (!waited) await new Promise((resolve) => setTimeout(resolve, 20));
    }

    // The sweep: with the old order this waited on the job, and Postgres killed one side.
    await unlisting.query(`update trades.service_jobs set status = 'cancelled' where id = $1`, [
      job.id,
    ]);
    await unlisting.query(`update trades.providers set status = 'archived' where id = $1`, [
      provider,
    ]);
    await unlisting.query('commit');
    unlisting.release();
    // After the release, so a failed check can't leave the connection held.
    assert.ok(waited, 'scheduling should have waited on the business lock');

    const outcome = await scheduling;
    assert.equal(outcome.ok, false, 'a cancelled job can’t be scheduled');
    // The app's own refusal, not a deadlock surfacing as a 500.
    assert.equal((outcome as { error: { code?: string } }).error.code, 'SERVICE_ACTION_REFUSED');
    const { rows } = await pool.query<{ status: string }>(
      `select status from trades.service_jobs where id = $1`,
      [job.id],
    );
    assert.equal(rows[0]!.status, 'cancelled');
  },
);
