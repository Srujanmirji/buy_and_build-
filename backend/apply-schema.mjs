/**
 * Applies schema.sql to a real Postgres and smoke-tests the result.
 *
 * schema.sql needs no extensions, so schema.test.mjs already covers it in full
 * against PGlite. This script exists to put it on the real server and confirm
 * the objects actually landed.
 *
 * Put the connection string in backend/.env (gitignored, and unlike an export
 * it never lands in shell history):
 *
 *   DATABASE_URL=postgresql://user:password@host:port/database
 *
 * Then: pnpm --filter @buybuild/backend db:apply
 *
 * Never paste DATABASE_URL into a chat or commit it — it carries the password.
 * This script prints the host only, never the full URL.
 */
import pg from 'pg';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

// Node's --env-file does NOT override a variable already set in the shell, so
// a stale `export DATABASE_URL=...` silently beats the .env file and the edits
// you make there appear to do nothing. Say so rather than let it puzzle anyone.
const envFile = join(here, '.env');
if (existsSync(envFile) && process.env.DATABASE_URL) {
  const fromFile = readFileSync(envFile, 'utf8').match(/^\s*DATABASE_URL\s*=\s*(.+)$/m)?.[1];
  const cleaned = fromFile?.trim().replace(/^['"]|['"]$/g, '');
  // A value still full of ${{...}} is Railway's raw template, not a competing
  // configuration — it cannot be what the user meant to connect with, so it is
  // not worth stopping for.
  if (cleaned && !cleaned.includes('${{') && cleaned !== process.env.DATABASE_URL) {
    console.error('backend/.env sets a different DATABASE_URL than your shell does,');
    console.error('and the shell wins. Run `unset DATABASE_URL` and try again.');
    process.exit(1);
  }
}

// PUBLIC first. Under `railway run`, Railway injects DATABASE_URL pointing at
// the private *.railway.internal host, which resolves only from inside their
// network — DATABASE_PUBLIC_URL is the one that works from a laptop.
const url = process.env.DATABASE_PUBLIC_URL || process.env.DATABASE_URL;
if (!url) {
  console.error('No DATABASE_PUBLIC_URL or DATABASE_URL in the environment.\n');
  console.error('Either run it through Railway:\n');
  console.error('  railway run pnpm --filter @buybuild/backend db:apply\n');
  console.error('or create backend/.env (gitignored) containing:\n');
  console.error('  DATABASE_URL=postgresql://user:password@host:port/database');
  process.exit(1);
}

if (/railway\.internal/.test(url)) {
  console.error('That URL points at a *.railway.internal host, which resolves only');
  console.error('from inside Railway. Use the public proxy host (*.proxy.rlwy.net),');
  console.error('which Railway exposes as DATABASE_PUBLIC_URL.');
  process.exit(1);
}

// Catches the unedited-template case, which otherwise surfaces as a bare
// "password authentication failed" and reads like a real credential problem.
const placeholder = url.match(/PASTE_[A-Z_]+|NEW_PASSWORD|THE_REAL_PASSWORD|<[^>]+>|\$\{\{[^}]*\}\}/);
if (placeholder) {
  console.error(`The connection URL still contains the placeholder "${placeholder[0]}".`);
  if (placeholder[0].startsWith('${{')) {
    // Railway expands its own ${{NAME}} references only within the service that
    // owns them, so an unexpanded one here means the wrong service is linked.
    console.error('\nThat is Railway\'s own templating, unexpanded — which means the command');
    console.error('ran against the wrong service. Name the database service explicitly:\n');
    console.error('  railway run --service Postgres pnpm --filter @buybuild/backend db:apply\n');
    console.error('`railway status` shows what is currently linked.');
  } else {
    console.error('Replace it with the real value from Railway → Postgres → Variables.');
  }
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

try {
  await client.connect();
} catch (e) {
  // A raw pg stack trace for a wrong password helps nobody. Name the cause.
  const why = {
    '28P01': 'the password is wrong — copy it again from Railway → Variables',
    '3D000': 'that database does not exist on the server',
    ENOTFOUND: 'that host does not resolve — check you used the PUBLIC url, not the .railway.internal one',
    ETIMEDOUT: 'the host did not answer — a .railway.internal host only works from inside Railway',
    ECONNREFUSED: 'nothing is listening on that port',
  }[e.code];
  console.error(`\nCould not connect to ${host}: ${why || e.message}`);
  process.exit(1);
}
console.log(`connected to ${host}`);

const { rows: [{ version }] } = await client.query('SELECT version()');
console.log(version.split(',')[0]);

const { rows: [{ exists: alreadyApplied }] } = await client.query(
  `SELECT to_regclass('referral.ledger_entries') IS NOT NULL AS exists`,
);

if (alreadyApplied && process.env.RESET === '1') {
  console.log('\nRESET=1 — dropping every schema and its data');
  await client.query(
    `DROP SCHEMA IF EXISTS referral, trades, estate, geo, identity CASCADE`,
  );
}

if (alreadyApplied && process.env.RESET !== '1') {
  // CREATE TYPE and CREATE TABLE are not idempotent, so re-running would fail
  // on the first type and roll back. Verify what is there instead.
  console.log('\nschema is already applied — skipping to verification');
  console.log('(RESET=1 drops all five schemas and their data, then reapplies)');
} else {
  // schema.sql is wrapped in BEGIN/COMMIT, so a failure anywhere rolls the whole
  // thing back and leaves the database untouched.
  console.log('\napplying schema.sql …');
  await client.query(readFileSync(join(here, 'schema.sql'), 'utf8'));
  console.log('applied');
}

// --- confirm the objects actually landed -----------------------------------
const failures = [];
const verify = async (name, fn) => {
  try {
    await fn();
    console.log(`  \u2713 ${name}`);
  } catch (e) {
    failures.push(`${name}: ${e.message}`);
    console.log(`  \u2717 ${name}: ${e.message}`);
  }
};

console.log('\nsmoke-testing the live database:');

await verify('all five schemas exist', async () => {
  const { rows } = await client.query(
    `SELECT nspname FROM pg_namespace
      WHERE nspname IN ('identity','geo','estate','trades','referral')`,
  );
  if (rows.length !== 5) {
    throw new Error(`found ${rows.length}: ${rows.map((r) => r.nspname).join(', ')}`);
  }
});

await verify('the ledger guards are attached', async () => {
  const { rows } = await client.query(
    `SELECT tgname FROM pg_trigger t
       JOIN pg_class c ON c.oid = t.tgrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'referral' AND c.relname = 'ledger_entries'
        AND NOT t.tgisinternal`,
  );
  const names = rows.map((r) => r.tgname);
  for (const need of ['ledger_entries_append_only', 'ledger_entries_validate']) {
    if (!names.includes(need)) throw new Error(`${need} is missing`);
  }
});

await verify('an award can be booked and cannot then be edited', async () => {
  // Row-level triggers fire per affected row, so an UPDATE against the empty
  // table proved nothing — it matched no rows and was trivially "accepted".
  // Book a real award first, inside a transaction that is always rolled back.
  await client.query('BEGIN');
  try {
    await client.query(`
      INSERT INTO identity.users (id, phone, full_name, role) VALUES
        ('11111111-1111-1111-1111-111111111111','+919845000001','Smoke Agent','agent'),
        ('22222222-2222-2222-2222-222222222222','+919845000002','Smoke Poster','buyer');
      INSERT INTO referral.agents (code, user_id, agent_name, is_approved)
        VALUES ('SMOKE001','11111111-1111-1111-1111-111111111111','Smoke Agent',TRUE);
      INSERT INTO referral.ledger_entries
        (agent_code, entry_type, points, listing_id, listing_kind, referred_user_id, note)
        VALUES ('SMOKE001','earn',400,'33333333-3333-3333-3333-333333333333',
                'property','22222222-2222-2222-2222-222222222222','smoke test');`);

    const { rows } = await client.query(
      `SELECT balance_points FROM referral.agent_balances WHERE code = 'SMOKE001'`,
    );
    if (Number(rows[0].balance_points) !== 400) {
      throw new Error(`balance came back as ${rows[0].balance_points}, expected 400`);
    }

    try {
      await client.query(`UPDATE referral.ledger_entries SET points = 99999`);
      throw new Error('the ledger accepted an UPDATE');
    } catch (e) {
      if (!/append-only/.test(e.message)) throw e;
    }
  } finally {
    await client.query('ROLLBACK');
  }
});

await verify('coordinates are numeric, not text', async () => {
  const { rows } = await client.query(
    `SELECT format_type(a.atttypid, a.atttypmod) AS type
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      -- relkind 'r' = ordinary table. Without it this also matches the indexes
      -- built on those columns, which carry attributes of the same name and
      -- doubled the count to 12.
      WHERE n.nspname IN ('geo','estate','trades') AND c.relkind = 'r'
        AND c.relname <> 'post_offices_raw'
        AND a.attname IN ('latitude','longitude') AND a.attnum > 0`,
  );
  if (rows.length !== 6) throw new Error(`expected 6 coordinate columns, found ${rows.length}`);
  const wrong = rows.filter((r) => r.type !== 'double precision');
  if (wrong.length) throw new Error(`wrong type: ${wrong.map((r) => r.type).join(', ')}`);
});

await verify('the referral rate is seeded', async () => {
  const { rows } = await client.query(
    `SELECT points_per_approved_listing AS p FROM referral.settings`,
  );
  if (rows.length !== 1) throw new Error(`expected 1 settings row, found ${rows.length}`);
  if (rows[0].p !== 400) throw new Error(`award rate is ${rows[0].p}, expected 400`);
});

await client.end();

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log('\nSchema is live and verified.');
