/**
 * Applies schema.sql to a real Postgres, then verifies the parts schema.test.mjs
 * cannot reach.
 *
 * PGlite has no PostGIS and no citext, so the geography columns, the GiST
 * indexes, and case-insensitive email uniqueness are stubbed there and go
 * untested. Those are exactly what this script checks after applying, against
 * the real server.
 *
 *   export DATABASE_URL='...'        # Railway → Postgres → Variables
 *   node backend/apply-schema.mjs
 *
 * Never paste DATABASE_URL into a chat or commit it — it carries the password.
 * This script prints the host only, never the full URL.
 */
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const REQUIRED_EXTENSIONS = ['postgis', 'citext'];

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.\n');
  console.error("  export DATABASE_URL='postgresql://...'   # Railway → Postgres → Variables");
  process.exit(1);
}

// Railway's public proxy endpoint terminates TLS with a certificate that does
// not match the hostname, so verification has to be off. The connection is
// still encrypted.
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });

const host = (() => {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown host';
  }
})();

await client.connect();
console.log(`connected to ${host}`);

const { rows: [{ version }] } = await client.query('SELECT version()');
console.log(version.split(',')[0]);

// Preflight. Without this, a missing PostGIS fails partway through the file
// with a message that reads like a syntax problem rather than a missing image.
const { rows: available } = await client.query(
  `SELECT name, default_version, installed_version
     FROM pg_available_extensions WHERE name = ANY($1)`,
  [REQUIRED_EXTENSIONS],
);
const missing = REQUIRED_EXTENSIONS.filter((e) => !available.some((r) => r.name === e));

if (missing.length) {
  console.error(`\nThis server cannot provide: ${missing.join(', ')}`);
  if (missing.includes('postgis')) {
    console.error(
      '\nRailway\'s standard Postgres image has no PostGIS. Either deploy the\n' +
        'PostGIS template instead (Railway → New → Database → search "PostGIS"),\n' +
        'or drop the geography columns and GiST indexes from schema.sql and lose\n' +
        'distance-based delivery pricing and radius search.',
    );
  }
  await client.end();
  process.exit(1);
}
console.log(`extensions available: ${available.map((r) => r.name).join(', ')}`);

// schema.sql is wrapped in BEGIN/COMMIT, so a failure anywhere rolls the whole
// thing back and leaves the database untouched.
console.log('\napplying schema.sql …');
await client.query(readFileSync(join(here, 'schema.sql'), 'utf8'));
console.log('applied');

// --- what PGlite could not check -------------------------------------------
const failures = [];
const verify = async (name, fn) => {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push(`${name}: ${e.message}`);
    console.log(`  ✗ ${name}: ${e.message}`);
  }
};

console.log('\nverifying what PGlite stubbed out:');

await verify('geography columns are real PostGIS, not text', async () => {
  const { rows } = await client.query(
    `SELECT c.relname AS tbl, a.attname AS col, format_type(a.atttypid, a.atttypmod) AS type
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname IN ('geo','estate','trades')
        AND a.attname IN ('centroid','location') AND a.attnum > 0`,
  );
  if (rows.length !== 3) throw new Error(`expected 3 geography columns, found ${rows.length}`);
  const wrong = rows.filter((r) => !r.type.startsWith('geography'));
  if (wrong.length) throw new Error(wrong.map((r) => `${r.tbl}.${r.col} is ${r.type}`).join(', '));
});

await verify('a radius query actually uses the GiST index', async () => {
  // AGENTS.md, known gotchas: a missing GiST index turns 8ms into 2s and still
  // looks fine in review. A seq scan here is the failure.
  await client.query(`SET LOCAL enable_seqscan = off`);
  const { rows } = await client.query(
    `EXPLAIN SELECT id FROM estate.listings
      WHERE ST_DWithin(location, ST_MakePoint(75.13, 15.36)::geography, 5000)`,
  );
  const plan = rows.map((r) => r['QUERY PLAN']).join(' ');
  if (!/listings_location_idx/.test(plan)) {
    throw new Error(`planner ignored the GiST index — ${plan.trim().slice(0, 120)}`);
  }
});

await verify('email uniqueness is case-insensitive', async () => {
  await client.query('BEGIN');
  try {
    await client.query(
      `INSERT INTO identity.users (phone, email, full_name)
       VALUES ('+919000000001','Case.Test@example.com','A')`,
    );
    await client.query(
      `INSERT INTO identity.users (phone, email, full_name)
       VALUES ('+919000000002','case.test@EXAMPLE.com','B')`,
    );
    throw new Error('two casings of the same address were both accepted');
  } catch (e) {
    if (!/duplicate key/.test(e.message)) throw e;
  } finally {
    await client.query('ROLLBACK');
  }
});

await client.end();

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log('\nSchema is live and verified.');
