import { defineConfig } from 'drizzle-kit';
import { withLockTimeout } from '../src/platform/database/migration-url.js';
import { assertLocalData } from '../src/platform/runtime/local-data-guard.js';

const databaseUrl = process.env.DATABASE_PUBLIC_URL ?? process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_PUBLIC_URL or DATABASE_URL is required to run migrations');
}

const { hostname } = new URL(databaseUrl);
// Migrations are the most destructive thing a laptop can run: same guard as the API.
assertLocalData('database', hostname);
const usesRailwayProxy = hostname.endsWith('.proxy.rlwy.net');

export default defineConfig({
  dbCredentials: {
    url: withLockTimeout(databaseUrl),
    ssl: usesRailwayProxy ? { rejectUnauthorized: false } : undefined,
  },
  dialect: 'postgresql',
  out: './db/migrations',
  schema: './src/modules/**/*.schema.ts',
});
