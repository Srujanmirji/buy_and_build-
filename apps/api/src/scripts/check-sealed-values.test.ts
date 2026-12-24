import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { panContext } from '../modules/identity/identity-numbers.js';
import { closeAfterEach } from '../platform/database/test-databases.js';
import { seal } from '../platform/crypto/seal.js';
import { checkSealedValues } from './check-sealed-values.js';

/** After a restore: do the keys at hand still open what the database holds? */
const here = dirname(fileURLToPath(import.meta.url));
const track = closeAfterEach();
const identityKey = randomBytes(32);
const payoutKey = randomBytes(32);
const env = {
  IDENTITY_NUMBER_KEY: identityKey.toString('base64'),
  PAYOUT_ACCOUNT_KEY: payoutKey.toString('base64'),
};

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const local = drizzle(pg);
  await migrate(local, { migrationsFolder: join(here, '../../db/migrations') });
  return { db: local as unknown as NodePgDatabase, pg };
}

async function withSealedValues() {
  const { db, pg } = await setup();
  const user = (
    await pg.query<{ id: string }>(
      `insert into identity.users (phone) values ('+919800000611') returning id`,
    )
  ).rows[0]!.id;
  await pg.query(
    `insert into identity.seller_applications (user_id, reference_number, pan_enc, pan_last4)
     values ($1, 'BNB-SELLER-9', $2, '222B')`,
    [user, seal(identityKey, panContext.sellerApplication(user), 'BBBBB2222B')],
  );
  await pg.query(
    `insert into referral.agents (code, user_id, agent_name, payout_account_name, payout_ifsc,
       payout_account_enc, payout_account_last4)
     values ('AGENT001', $1, 'Asha', 'Asha', 'HDFC0001234', $2, '6789')`,
    [user, seal(payoutKey, 'AGENT001', '123456789')],
  );
  return db;
}

test('the right keys open a PAN and a payout account, and no number is printed', async () => {
  const report = await checkSealedValues(await withSealedValues(), env);

  assert.deepEqual(report, {
    agentApplications: 'none stored',
    sellerApplications: 'opened',
    providerChecks: 'none stored',
    payoutAccounts: 'opened',
  });
});

test('another key does not open them', async () => {
  const report = await checkSealedValues(await withSealedValues(), {
    ...env,
    PAYOUT_ACCOUNT_KEY: randomBytes(32).toString('base64'),
  });

  assert.equal(report.payoutAccounts, 'DID NOT OPEN');
  assert.equal(report.sellerApplications, 'opened');
});

test('a missing key is an error, not a pass', async () => {
  const { db } = await setup();

  await assert.rejects(checkSealedValues(db, {}), /IDENTITY_NUMBER_KEY is not set/);
});

test('every sealing key is on the list a rebuild is done from', () => {
  const src = join(here, '..');
  const names = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .flatMap((file) =>
      [
        ...readFileSync(join(src, file), 'utf8').matchAll(/readSealKey\([^,]+,\s*'([A-Z_]+)'\)/g),
      ].map((match) => match[1]!),
    );
  const list = readFileSync(join(here, '../../../../docs/engineering/ENVIRONMENT.md'), 'utf8');

  assert.ok(names.length >= 2);
  assert.deepEqual(
    names.filter((name) => !list.includes(`\`${name}\``)),
    [],
  );
});
