import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';

import { assertLocalData } from '../runtime/local-data-guard.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

/**
 * Why a test needing a real server is skipped, or false when it can run.
 *
 * PGlite has one connection, so two transactions never wait on each other's
 * row locks there. Tests of those locks need a real Postgres server, named by
 * TEST_DATABASE_URL (CI runs them in their own job). Without it they skip.
 */
export const needsPostgresServer = process.env.TEST_DATABASE_URL
  ? false
  : 'set TEST_DATABASE_URL to a local Postgres to run lock tests';

/**
 * A new, migrated database on the TEST_DATABASE_URL server, dropped when the
 * test ends. The pool has room for every caller a test starts at once.
 */
export async function scratchPostgres(t: TestContext) {
  const serverUrl = new URL(process.env.TEST_DATABASE_URL ?? '');
  assertLocalData('database', serverUrl.hostname);

  const name = `bb_test_${randomBytes(6).toString('hex')}`;
  await onServer(serverUrl, `create database ${name}`);

  const databaseUrl = new URL(serverUrl);
  databaseUrl.pathname = `/${name}`;
  const pool = new Pool({ connectionString: databaseUrl.href, max: 20 });
  const closed: Promise<unknown>[] = [];
  // Not events.once: it would also reject, with nobody listening, on a connection error.
  pool.on('connect', (client) => closed.push(new Promise((done) => client.once('end', done))));

  t.after(async () => {
    await pool.end();
    // end() resolves before the connections have closed, and the forced drop
    // would cut off any still closing, failing the test that just passed.
    await Promise.all(closed);
    await onServer(serverUrl, `drop database ${name} with (force)`);
  });

  const db = drizzle({ client: pool });
  await migrate(db, { migrationsFolder });
  return { db, pool };
}

async function onServer(serverUrl: URL, statement: string) {
  const client = new Client({ connectionString: serverUrl.href });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}
