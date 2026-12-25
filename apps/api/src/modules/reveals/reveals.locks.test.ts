import assert from 'node:assert/strict';
import test from 'node:test';

import { needsPostgresServer, scratchPostgres } from '../../platform/database/scratch-postgres.js';
import { PremiumRepository } from '../premium/premium.repository.js';
import { PremiumService } from '../premium/premium.service.js';
import { RevealsRepository } from './reveals.repository.js';

/**
 * The monthly reveal allowance, with every reveal pressed at once.
 *
 * Each spend counts this month's reveals, then adds one. Two of them side by
 * side would both count the same number, and both be allowed, unless the user
 * row lock makes them queue. Only a real server has a second connection to
 * race with, so this needs TEST_DATABASE_URL.
 */
test(
  'reveals pressed at once never spend more than the monthly allowance',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool } = await scratchPostgres(t);
    const {
      rows: [user],
    } = await pool.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000501') returning id`,
    );
    const reveals = new RevealsRepository(db);
    // The allowance an admin set, read the way the service reads it.
    await pool.query('update premium.settings set free_monthly_reveals = 3');
    const quota = await new PremiumService(new PremiumRepository(db)).monthlyRevealAllowance();
    assert.equal(quota, 3);
    const attempts = 12;

    const results = await Promise.all(
      Array.from({ length: attempts }, (_, index) =>
        reveals.spend({
          userId: user!.id,
          subjectType: 'listing',
          subjectCode: `prp-${index}`,
          subjectName: `Listing ${index}`,
          phone: '+919800000600',
          monthlyQuota: quota,
          now: new Date(),
        }),
      ),
    );

    const { rows } = await pool.query<{ count: number }>(
      `select count(*)::int as count from reveals.contact_reveals where user_id = $1`,
      [user!.id],
    );
    assert.equal(rows[0]!.count, quota);
    assert.equal(results.filter((result) => result.ok).length, quota);
  },
);

test(
  'the same number asked for at once is recorded once, and every ask is answered',
  { skip: needsPostgresServer },
  async (t) => {
    const { db, pool } = await scratchPostgres(t);
    const {
      rows: [user],
    } = await pool.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000502') returning id`,
    );
    const reveals = new RevealsRepository(db);

    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        reveals.spend({
          userId: user!.id,
          subjectType: 'listing',
          subjectCode: 'prp-same',
          subjectName: 'Listing',
          phone: '+919800000600',
          monthlyQuota: 1,
          now: new Date(),
        }),
      ),
    );

    const { rows } = await pool.query<{ count: number }>(
      `select count(*)::int as count from reveals.contact_reveals where user_id = $1`,
      [user!.id],
    );
    assert.equal(rows[0]!.count, 1);
    assert.ok(results.every((result) => result.ok));
  },
);
