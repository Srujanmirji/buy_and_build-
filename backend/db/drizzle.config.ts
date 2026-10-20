import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_PUBLIC_URL ?? process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_PUBLIC_URL or DATABASE_URL is required to run migrations');
}

const usesRailwayProxy = new URL(databaseUrl).hostname.endsWith('.proxy.rlwy.net');

export default defineConfig({
  dbCredentials: {
    url: databaseUrl,
    ssl: usesRailwayProxy ? { rejectUnauthorized: false } : undefined,
  },
  dialect: 'postgresql',
  out: './db/migrations',
  schema: './src/modules/**/*.schema.ts',
});
