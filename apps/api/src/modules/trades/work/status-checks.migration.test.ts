import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

/** PRA-DB-013 and PRA-DB-014, against the database the checked-in migrations build. */
const pg = new PGlite({ extensions: { pg_trgm } });
const ID = `'11111111-1111-4111-8111-111111111111'`;

before(async () => {
  await migrate(drizzle(pg), {
    migrationsFolder: fileURLToPath(new URL('../../../../db/migrations', import.meta.url)),
  });
  // Skips the foreign keys, so a row needs no parents. CHECK constraints still apply.
  await pg.exec('set session_replication_role = replica');
  await pg.exec(`
    insert into trades.service_requests (id, customer_id, service_id, brief, pincode, address)
      values (${ID}, ${ID}, 's', 'b', '580021', 'a');
    insert into trades.service_quotes (id, request_id, provider_id, price_paise, scope, exclusions, materials, expires_at)
      values (${ID}, ${ID}, ${ID}, 1, 's', 'e', 'm', now());
    insert into trades.service_jobs (id, customer_id, provider_id, service_id, price_paise, scope, address, pincode, niche, arrival_code, idempotency_key)
      values (${ID}, ${ID}, ${ID}, 's', 1, 's', 'a', '580021', 'n', '1', ${ID});
  `);
});
after(() => pg.close());

const COLUMNS = [
  {
    table: 'service_requests',
    column: 'status',
    constraint: 'service_request_status_check',
    known: ['open', 'accepted', 'withdrawn'],
  },
  {
    table: 'service_quotes',
    column: 'status',
    constraint: 'service_quote_status_check',
    known: ['offered', 'superseded', 'accepted', 'declined', 'withdrawn'],
  },
  {
    table: 'service_jobs',
    column: 'status',
    constraint: 'service_job_status_check',
    known: [
      'requested',
      'accepted',
      'scheduled',
      'on_the_way',
      'arrived',
      'in_progress',
      'site_visit',
      'planning',
      'milestone_work',
      'milestone_review',
      'milestone_approved',
      'inspection',
      'awaiting_approval',
      'repairing',
      'testing',
      'completion_pending',
      'completed',
      'cancelled',
      'rejected',
      'disputed',
    ],
  },
  {
    table: 'service_jobs',
    column: 'payment_status',
    constraint: 'service_job_payment_status_check',
    known: ['pay_provider_directly', 'customer_reported', 'provider_acknowledged'],
  },
];

for (const { table, column, constraint, known } of COLUMNS) {
  test(`trades.${table}.${column} takes every value the app writes and no other`, async () => {
    for (const value of known) await pg.query(`update trades.${table} set ${column} = $1`, [value]);
    await assert.rejects(
      pg.query(`update trades.${table} set ${column} = 'nonsense'`),
      new RegExp(constraint),
    );
  });
}

test('the two frequent lookups have an index', async () => {
  const { rows } = await pg.query<{ indexname: string; indexdef: string }>(
    `select indexname, indexdef from pg_indexes
     where indexname in ('orders_by_gateway_order_idx', 'service_recipient_provider')
     order by indexname`,
  );
  assert.deepEqual(
    rows.map((row) => row.indexname),
    ['orders_by_gateway_order_idx', 'service_recipient_provider'],
  );
  assert.match(rows[0]!.indexdef, /UNIQUE.*gateway_order_id.*IS NOT NULL/);
  assert.match(rows[1]!.indexdef, /provider_id/);
});
