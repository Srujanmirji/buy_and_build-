import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { openPan } from '../modules/identity/identity-numbers.js';
import { closeAfterEach } from '../platform/database/test-databases.js';
import { sealIdentityNumbers } from './seal-identity-numbers.js';

/** Sealing the PANs stored in the clear before sealing existed, once, safely rerun. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();
const env = { IDENTITY_NUMBER_KEY: randomBytes(32).toString('base64') };

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const one = async (sql: string, params: unknown[] = []) =>
    (await pg.query<{ id: string }>(sql, params)).rows[0]!.id;

  const agent = await one(
    `insert into identity.users (phone) values ('+919800000601') returning id`,
  );
  const seller = await one(
    `insert into identity.users (phone) values ('+919800000602') returning id`,
  );
  const owner = await one(
    `insert into identity.users (phone) values ('+919800000603') returning id`,
  );
  await pg.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, status, pan_number)
     values ($1, 'BNB-AGENT-2026-000001', 'independent_agent', 'submitted', 'AAAAA1111A')`,
    [agent],
  );
  await pg.query(
    `insert into identity.seller_applications (user_id, reference_number, pan_number) values ($1, 'BNB-SELLER-1', 'BBBBB2222B')`,
    [seller],
  );
  const provider = await one(
    `insert into trades.providers (listing_code, posted_by_user_id, business_name, category, city, locality, status)
     values ('SRV-OLD', $1, 'Old repairs', 'plumbers', 'Hubballi', 'Vidyanagar', 'published') returning id`,
    [owner],
  );
  await pg.query(
    `insert into trades.provider_verification_checks (provider_id, kind, reference, storage_key, file_name)
     values ($1, 'identity', 'CCCCC3333C', 'kyc/1', 'pan.pdf'), ($1, 'gstin', '29ABCDE1234F1Z5', 'kyc/2', 'gst.pdf')`,
    [provider],
  );
  return { agent, db, pg, provider, seller };
}

test('every PAN stored in the clear is sealed, and only its last four stay readable', async () => {
  const { agent, db, pg, provider, seller } = await setup();

  const report = await sealIdentityNumbers(db as never, env);
  assert.deepEqual(report, { agentApplications: 1, sellerApplications: 1, providerChecks: 1 });

  const agentRow = (
    await pg.query<Record<string, string | null>>(`select * from identity.agent_applications`)
  ).rows[0]!;
  assert.equal(agentRow.pan_number, null);
  assert.equal(agentRow.pan_last4, '111A');
  assert.equal(openPan(agentRow.pan_enc!, `agent_application:${agent}`, env), 'AAAAA1111A');

  const sellerRow = (
    await pg.query<Record<string, string | null>>(`select * from identity.seller_applications`)
  ).rows[0]!;
  assert.equal(sellerRow.pan_number, null);
  assert.equal(openPan(sellerRow.pan_enc!, `seller_application:${seller}`, env), 'BBBBB2222B');

  const checks = (
    await pg.query<Record<string, string | null>>(
      `select * from trades.provider_verification_checks order by kind`,
    )
  ).rows;
  const gstin = checks.find((c) => c.kind === 'gstin')!;
  const identity = checks.find((c) => c.kind === 'identity')!;
  assert.equal(gstin.reference, '29ABCDE1234F1Z5', 'a GSTIN is left as it is');
  assert.equal(identity.reference, null);
  assert.equal(identity.reference_last4, '333C');
  assert.equal(openPan(identity.reference_enc!, `provider_check:${provider}`, env), 'CCCCC3333C');
});

test('run again, it changes nothing', async () => {
  const { db, pg } = await setup();
  await sealIdentityNumbers(db as never, env);
  const before = (await pg.query(`select pan_enc from identity.agent_applications`)).rows;

  assert.deepEqual(await sealIdentityNumbers(db as never, env), {
    agentApplications: 0,
    sellerApplications: 0,
    providerChecks: 0,
  });
  assert.deepEqual(
    (await pg.query(`select pan_enc from identity.agent_applications`)).rows,
    before,
  );
});

test('without the key it refuses to start, and changes nothing', async () => {
  const { db, pg } = await setup();
  await assert.rejects(sealIdentityNumbers(db as never, {}), /IDENTITY_NUMBER_KEY/);
  assert.equal(
    (await pg.query<{ pan_number: string }>(`select pan_number from identity.agent_applications`))
      .rows[0]!.pan_number,
    'AAAAA1111A',
  );
});

test('a plain PAN written beside an older sealed one, during a deploy, is the one sealed', async () => {
  const { db, pg, provider } = await setup();
  await sealIdentityNumbers(db as never, env);
  // The previous release overwrote the sealed check with a corrected PAN.
  await pg.query(
    `update trades.provider_verification_checks set reference = 'DDDDD4444D' where kind = 'identity'`,
  );

  assert.equal((await sealIdentityNumbers(db as never, env)).providerChecks, 1);
  const row = (
    await pg.query<Record<string, string | null>>(
      `select * from trades.provider_verification_checks where kind = 'identity'`,
    )
  ).rows[0]!;
  assert.equal(row.reference, null);
  assert.equal(row.reference_last4, '444D');
  assert.equal(openPan(row.reference_enc!, `provider_check:${provider}`, env), 'DDDDD4444D');
});
