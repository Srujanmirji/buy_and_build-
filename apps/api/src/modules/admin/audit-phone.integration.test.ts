import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { pino } from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { erasedPhone } from '../identity/erased-phone.js';
import { AuditRepository } from './audit.repository.js';

/**
 * Audit rows are append-only, so a phone number written into one outlives the
 * account. The number is shown from the account record instead.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const PHONE = '+919800009502';

test('no phone number is stored, and the list shows it only while the account has it', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [admin, person] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone) values ('+919800009501'), ($1) returning id`,
      [PHONE],
    )
  ).rows.map((row) => row.id) as [string, string];
  const audit = new AuditRepository(db as never, pino({ enabled: false }));
  const entry = {
    actorUserId: admin,
    detail: { phone: PHONE, reason: 'spam' },
    subjectId: person,
    subjectType: 'user',
  };

  await audit.record({ ...entry, action: 'user.blocked' });
  await audit.recordBefore({ ...entry, action: 'user.disabled' });

  const stored = async () =>
    (await pg.query<{ detail: unknown }>(`select detail from audit.entries`)).rows.map(
      (row) => row.detail,
    );
  assert.deepEqual(await stored(), [{ reason: 'spam' }, { reason: 'spam' }]);

  // A row from before this rule, which the table does not let anyone rewrite.
  await pg.query(
    `insert into audit.entries(actor_user_id, action, subject_type, subject_id, detail)
     values ($1, 'user.blocked', 'user', $2, $3)`,
    [admin, person, JSON.stringify({ phone: PHONE })],
  );
  const shown = async () =>
    (await audit.list()).map((row) => (row.detail as { phone?: string }).phone);
  assert.deepEqual(await shown(), [PHONE, PHONE, PHONE]);

  await pg.query(`update identity.users set phone = $1 where id = $2`, [
    erasedPhone(person),
    person,
  ]);

  assert.deepEqual(await shown(), [undefined, undefined, undefined]);
});
