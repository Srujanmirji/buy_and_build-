import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { assertLocalData } from '../runtime/local-data-guard.js';
import { shareOf } from '../runtime/workers.js';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

const { hostname } = new URL(databaseUrl);
assertLocalData('database', hostname);
const usesRailwayProxy = hostname.endsWith('.proxy.rlwy.net');

// Railway's Variables panel offers both DATABASE_URL (private) and
// DATABASE_PUBLIC_URL (proxied). The private *.railway.internal host resolves
// only from inside Railway, so locally it fails at first query rather than at
// boot — a 500 on the request that finally touches the database, a long way
// from the config that caused it. Say it here instead.
if (hostname.endsWith('.railway.internal') && !process.env.RAILWAY_ENVIRONMENT) {
  throw new Error(
    `DATABASE_URL points at ${hostname}, which resolves only inside Railway. ` +
      'Locally, use the public proxy host from DATABASE_PUBLIC_URL (*.proxy.rlwy.net).',
  );
}

// pg defaults to 10 connections, which caps the API long before Node does.
// Keep max × replicas under Postgres's max_connections (100 on Railway).
const DEFAULT_POOL_MAX = 20;
// Per process: with several copies of the API on one replica (WEB_CONCURRENCY),
// each gets its share, so a replica's connections to Postgres do not multiply.
const poolMax = Number(process.env.DB_POOL_MAX) || shareOf(DEFAULT_POOL_MAX);

export const databasePool = new Pool({
  connectionString: databaseUrl,
  ssl: usesRailwayProxy ? { rejectUnauthorized: false } : undefined,
  max: poolMax,
  // A saturated pool should fail a request in seconds, not hang it forever.
  connectionTimeoutMillis: 5_000,
  // One slow query or a transaction left open must not hold a connection the
  // other requests are waiting for. Migrations use their own connection.
  statement_timeout: 10_000,
  idle_in_transaction_session_timeout: 10_000,
});

export const database = drizzle({ client: databasePool });

const PING_TIMEOUT_MS = 2_000;

/** For /health: rejects unless Postgres answers within two seconds. */
export async function pingDatabase(): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      databasePool.query('select 1'),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('database ping timed out')), PING_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const WAIT_BETWEEN_PINGS_MS = 1_000;

/**
 * Resolves once Postgres answers. main.ts waits here before it listens, so a
 * process that cannot reach the database is never given a request, and a deploy
 * of it never passes Railway's health check (.railway/railway.ts).
 */
export async function waitForDatabase(onWait: (error: unknown) => void): Promise<void> {
  for (;;) {
    try {
      return await pingDatabase();
    } catch (error) {
      onWait(error);
      await new Promise((resolve) => setTimeout(resolve, WAIT_BETWEEN_PINGS_MS));
    }
  }
}
