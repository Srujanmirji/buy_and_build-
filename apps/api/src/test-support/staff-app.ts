import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { hashSessionToken, IdentityService } from '../modules/identity/identity.service.js';
import { IdentityRepository } from '../modules/identity/identity.repository.js';
import { NotificationsRepository } from '../modules/notifications/notifications.repository.js';
import { NotificationsService } from '../modules/notifications/notifications.service.js';
import { buildApp, seed, SWEEP_ENV } from './whole-app.js';

/**
 * The whole app on a seeded database with its real identity service, for the
 * tests of how long a session carries its rights. Test support only.
 */
export async function startStaffApp(t: TestContext) {
  const saved = Object.keys(SWEEP_ENV).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, SWEEP_ENV);
  const storageDir = await mkdtemp(join(tmpdir(), 'bnb-staff-'));
  const pg = new PGlite({ extensions: { pg_trgm } });
  const db = drizzle(pg);
  await migrate(db, {
    migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations'),
  });
  const ids = await seed(pg, storageDir);
  const server = buildApp(
    db as never,
    storageDir,
    new NotificationsService(new NotificationsRepository()),
  ).listen(0);
  t.after(async () => {
    server.close();
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await pg.close();
    await rm(storageDir, { recursive: true, force: true });
  });
  const { port } = server.address() as AddressInfo;

  let visitor = 0;
  /** A request as the holder of `token`, each from its own address. */
  const call = async (token: string, method: string, path: string, body?: object) => {
    visitor += 1;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-real-ip': `10.8.${visitor >> 8}.${visitor & 255}`,
      },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const text = await response.text();
    let code: string | undefined;
    try {
      code = (JSON.parse(text) as { code?: string }).code;
    } catch {
      // A file or an empty answer has no code.
    }
    return { status: response.status, code, text };
  };

  /** Makes the session behind `token` this many minutes old. */
  const age = async (token: string, minutes: number) => {
    await pg.query(
      `update identity.sessions
          set created_at = now() - make_interval(mins => $2), revoked_at = null
        where token_hash = $1`,
      [hashSessionToken(token), minutes],
    );
  };

  const identity = new IdentityService(new IdentityRepository(db as never), async () => '');

  return { age, call, identity, ids, pg };
}
