import assert from 'node:assert/strict';
import test from 'node:test';

import pg from 'pg';

/** What node-postgres will send as the connection's startup options. */
const optionsSent = (connectionString: string) =>
  (
    new pg.Client({ connectionString }) as unknown as {
      connectionParameters: { options?: string };
    }
  ).connectionParameters.options;

test('the migration connection gives up on a lock after 5 seconds, keeping the URL intact', async () => {
  delete process.env.DATABASE_PUBLIC_URL;
  process.env.DATABASE_URL =
    'postgres://app:p%40ss%3Aword@localhost:5432/buybuild?options=-c%20search_path%3Dpublic';
  const { default: config } = await import('../../../db/drizzle.config.js');
  const { url } = (config as unknown as { dbCredentials: { url: string } }).dbCredentials;

  assert.equal(optionsSent(url), '-c search_path=public -c lock_timeout=5s');
  const client = new pg.Client({ connectionString: url });
  assert.equal(client.password, 'p@ss:word');
  assert.equal(client.database, 'buybuild');
});
