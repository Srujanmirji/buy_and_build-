import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';

import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { eraseTradesAccount } from './account-erasure.js';
import { ProfessionalsService } from './professionals/professionals.service.js';
import { ServicesRepository } from './work/services.repository.js';
import { ServicesService } from './work/services.service.js';

/**
 * A customer books or accepts a quote at the moment the business owner
 * deletes their account. Without a lock the booking reads the business as
 * still published and lands after the cleanup has swept its jobs, leaving
 * live work against a business that is gone.
 *
 * Only a real server has a second connection to race with, so this needs
 * TEST_DATABASE_URL.
 */
const DAY = 86_400_000;

async function setup(t: TestContext) {
  const { db, pool } = await scratchPostgres(t);
  const one = async (statement: string, params: unknown[] = []) =>
    (await pool.query<{ id: string }>(statement, params)).rows[0]!.id;
  const customer = await one(
    `insert into identity.users (phone) values ('+919800000901') returning id`,
  );
  const owner = await one(
    `insert into identity.users (phone) values ('+919800000902') returning id`,
  );
  const provider = await one(
    `insert into trades.providers (listing_code, posted_by_user_id, business_name, category, city, locality, status)
     values ('SRV-LOCK', $1, 'Local repairs', 'plumbers', 'Hubballi', 'Vidyanagar', 'published') returning id`,
    [owner],
  );
  const notifier = new NotificationsService(new NotificationsRepository());
  const service = new ServicesService(new ServicesRepository(db as never), notifier);

  /**
   * Runs the owner's erasure up to just before commit, starts `race` while
   * the erasure's transaction is still open, and commits once `race` is
   * either waiting on a lock or already done.
   */
  const eraseWhile = async <T>(race: () => Promise<T>) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let swept!: () => void;
    const sweptOnce = new Promise<void>((resolve) => (swept = resolve));
    const erasure = db.transaction(async (tx) => {
      // As identity's eraseAccount does around every module's part.
      await tx.execute(`select 1 from identity.users where id = '${owner}' for update`);
      await eraseTradesAccount(tx as never, owner, '+919800000902', notifier);
      await tx.execute(`update identity.users set disabled_at = now() where id = '${owner}'`);
      swept();
      await gate;
    });
    await sweptOnce;

    const outcome = race().then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    let settled = false;
    void outcome.then(() => (settled = true));
    for (let tries = 0; tries < 50 && !settled; tries += 1) {
      const waiting = await pool.query(
        `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
      );
      if (waiting.rowCount) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    release();
    await erasure;
    return outcome;
  };

  const liveJobs = async () =>
    (
      await pool.query(
        `select 1 from trades.service_jobs
         where provider_id = $1 and status not in ('completed', 'cancelled', 'rejected')`,
        [provider],
      )
    ).rowCount;

  return { db, pool, notifier, service, customer, owner, provider, eraseWhile, liveJobs };
}

test(
  'a package booked while the owner deletes their account is refused, not left live',
  { skip: needsPostgresServer },
  async (t) => {
    const x = await setup(t);
    const offering = await x.service.offering(x.owner, {
      providerId: x.provider,
      serviceId: 'plumbers',
      title: 'Tap inspection',
      pricePaise: 15_000,
      unit: 'visit',
      inclusions: 'Inspect and diagnose the tap',
      pincodes: ['580021'],
    });
    const slot = await x.service.slot(x.owner, offering.id, {
      startsAt: new Date(Date.now() + 2 * DAY).toISOString(),
      endsAt: new Date(Date.now() + 2 * DAY + 3_600_000).toISOString(),
      capacity: 1,
    });

    const outcome = await x.eraseWhile(() =>
      x.service.book(x.customer, {
        offeringId: offering.id,
        slotId: slot.id,
        quantity: 1,
        pincode: '580021',
        address: 'House 12, Vidyanagar',
        idempotencyKey: randomUUID(),
      }),
    );

    assert.equal(outcome.ok, false, 'the booking must not go through');
    assert.equal(await x.liveJobs(), 0);
    const reserved = await x.pool.query<{ reserved: number }>(
      `select reserved from trades.service_slots where id = $1`,
      [slot.id],
    );
    assert.equal(reserved.rows[0]!.reserved, 0);
  },
);

test(
  'a quote accepted while the owner deletes their account stays withdrawn',
  { skip: needsPostgresServer },
  async (t) => {
    const x = await setup(t);
    const request = await x.service.request(x.customer, {
      serviceId: 'plumbers',
      providerCodes: ['SRV-LOCK'],
      brief: 'Fix a leaking kitchen tap',
      pincode: '580021',
      address: 'House 12, Vidyanagar',
    });
    const quote = await x.service.quote(x.owner, request.id, {
      providerId: x.provider,
      pricePaise: 50_000,
      scope: 'Repair tap',
      exclusions: 'New tap',
      materials: 'Customer supplies',
      expiresAt: new Date(Date.now() + DAY).toISOString(),
    });

    const outcome = await x.eraseWhile(() =>
      x.service.acceptQuote(x.customer, quote.id, randomUUID()),
    );

    assert.equal(outcome.ok, false, 'the acceptance must not go through');
    assert.equal(await x.liveJobs(), 0);
    const status = await x.pool.query<{ status: string }>(
      `select status from trades.service_quotes where id = $1`,
      [quote.id],
    );
    assert.equal(status.rows[0]!.status, 'withdrawn');
  },
);

test(
  'a booking already under way when the owner deletes their account is swept up, not left live',
  { skip: needsPostgresServer },
  async (t) => {
    const x = await setup(t);
    const offering = await x.service.offering(x.owner, {
      providerId: x.provider,
      serviceId: 'plumbers',
      title: 'Tap inspection',
      pricePaise: 15_000,
      unit: 'visit',
      inclusions: 'Inspect and diagnose the tap',
      pincodes: ['580021'],
    });
    const slot = await x.service.slot(x.owner, offering.id, {
      startsAt: new Date(Date.now() + 2 * DAY).toISOString(),
      endsAt: new Date(Date.now() + 2 * DAY + 3_600_000).toISOString(),
      capacity: 1,
    });
    const lockWaits = async () =>
      (
        await x.pool.query(
          `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
        )
      ).rowCount ?? 0;
    const until = async (waits: number) => {
      for (let tries = 0; tries < 100 && (await lockWaits()) < waits; tries += 1)
        await new Promise((resolve) => setTimeout(resolve, 20));
    };

    // Hold the slot so the booking stops after taking its hold on the business.
    const gate = await x.pool.connect();
    try {
      await gate.query('begin');
      await gate.query('select 1 from trades.service_slots where id = $1 for update', [slot.id]);
      const booking = x.service
        .book(x.customer, {
          offeringId: offering.id,
          slotId: slot.id,
          quantity: 1,
          pincode: '580021',
          address: 'House 12, Vidyanagar',
          idempotencyKey: randomUUID(),
        })
        .catch(() => null);
      await until(1);
      const erasure = x.db.transaction((tx) =>
        eraseTradesAccount(tx as never, x.owner, '+919800000902', x.notifier),
      );
      await until(2);
      await gate.query('rollback');
      await Promise.all([booking, erasure]);
    } finally {
      gate.release();
    }

    assert.equal(
      await x.liveJobs(),
      0,
      'the booking landed first, so the cleanup must have cancelled it',
    );
  },
);

test(
  'a portfolio item saved while the owner deletes their account keeps nothing',
  { skip: needsPostgresServer },
  async (t) => {
    const x = await setup(t);
    const professionals = new ProfessionalsService(new ServicesRepository(x.db as never), x.service);

    const outcome = await x.eraseWhile(() =>
      professionals.addPortfolio(x.owner, x.provider, {
        title: 'Villa',
        description: 'A villa in Dharwad',
        category: 'home',
        year: 2025,
        city: 'Dharwad',
        imageUrl: '',
      }),
    );

    assert.equal(outcome.ok, false, 'the item must not be saved');
    assert.equal((await x.pool.query('select 1 from trades.professional_portfolio')).rowCount, 0);
  },
);
