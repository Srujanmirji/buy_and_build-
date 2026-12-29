import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { IdentityRepository } from './identity.repository.js';
import { IdentityService } from './identity.service.js';

/** Staff sign in often, so the limits on texts must leave room for it. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const PHONE = '+919800000071';
const CODE = '482913';

test('twelve sign-ins in a row with the right code are never refused', async () => {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const service = new IdentityService(new IdentityRepository(db as never), async () => PHONE, {
    send: async () => {},
    verify: async (phone: string) => phone,
  });

  for (let signIn = 1; signIn <= 12; signIn += 1) {
    assert.equal((await service.sendOtp(PHONE, 'office')).allowed, true, `text ${signIn}`);
    const session = await service.verifyMsg91AndCreateSession({
      phone: PHONE,
      code: CODE,
      visitor: 'office',
      rememberMe: false,
    });
    assert.ok(session.sessionToken, `sign-in ${signIn}`);
  }
});
