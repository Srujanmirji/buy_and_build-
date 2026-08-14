/**
 * schema.sql rules that cost money if they are wrong.
 *
 * Runs against PGlite (Postgres compiled to WASM) so `pnpm test` needs no
 * database, no Docker, and no install beyond one dev dependency.
 *
 * WHAT THIS DOES NOT COVER: PGlite ships neither PostGIS nor citext, so both
 * are stubbed out below. The geography columns, the GiST indexes, and the
 * case-insensitive email uniqueness are NOT exercised here — they need a real
 * Postgres 16 + PostGIS. Everything else is the real query planner.
 *
 * Every check here has been mutation-tested: removing the guard it covers makes
 * it fail. If you add a constraint, add the check, then delete the constraint
 * and confirm the check goes red before you trust it.
 *
 *   node backend/schema.test.mjs
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const schemaPath = process.env.SCHEMA || join(dirname(fileURLToPath(import.meta.url)), 'schema.sql');

let sql = readFileSync(schemaPath, 'utf8')
  .replace(/CREATE EXTENSION IF NOT EXISTS "postgis";/, '-- postgis stubbed')
  .replace(/CREATE EXTENSION IF NOT EXISTS "citext";/, '-- citext stubbed')
  .replace(/\bCITEXT\b/g, 'TEXT')
  .replace(/geography\(Point, 4326\)/g, 'TEXT')
  .replace(/USING GIST \((centroid|location)\)/g, '($1)');

const db = new PGlite();
await db.exec(sql);
console.log('✓ schema applies');

const ok = [];
const bad = [];
const check = async (name, fn) => {
  try {
    await fn();
    ok.push(name);
  } catch (e) {
    bad.push(`${name}: ${e.message}`);
  }
};
// Asserts the statement is REJECTED. A statement that succeeds is the failure.
const mustReject = async (name, stmt, expect) => {
  try {
    await db.exec(stmt);
    bad.push(`${name}: was ACCEPTED but should have been rejected`);
  } catch (e) {
    if (expect && !e.message.includes(expect)) {
      bad.push(`${name}: rejected for the wrong reason — ${e.message}`);
    } else {
      ok.push(name);
    }
  }
};

// --- fixtures --------------------------------------------------------------
await db.exec(`
  INSERT INTO identity.users (id, phone, full_name, role) VALUES
    ('11111111-1111-1111-1111-111111111111', '+919845000001', 'Asha Agent', 'agent'),
    ('22222222-2222-2222-2222-222222222222', '+919845000002', 'Ravi Poster', 'buyer');
  INSERT INTO referral.agents (code, user_id, agent_name, is_approved) VALUES
    ('BNBASHA1', '11111111-1111-1111-1111-111111111111', 'Asha Agent', TRUE);
`);

// --- the rules that cost money if they are wrong ---------------------------

await check('earn credits 400 points', async () => {
  await db.exec(`
    INSERT INTO referral.ledger_entries
      (agent_code, entry_type, points, listing_id, listing_kind, referred_user_id, note)
    VALUES ('BNBASHA1', 'earn', 400, '33333333-3333-3333-3333-333333333333',
            'property', '22222222-2222-2222-2222-222222222222', 'Approved PROP-2026-0001');`);
  const r = await db.query(`SELECT balance_points FROM referral.agent_balances WHERE code='BNBASHA1'`);
  if (Number(r.rows[0].balance_points) !== 400) throw new Error(`balance ${r.rows[0].balance_points}`);
});

await mustReject('same listing cannot pay twice',
  `INSERT INTO referral.ledger_entries
     (agent_code, entry_type, points, listing_id, listing_kind, note)
   VALUES ('BNBASHA1','earn',400,'33333333-3333-3333-3333-333333333333','property','dupe');`,
  'duplicate key');

await mustReject('agent cannot earn on their own listing',
  `INSERT INTO referral.ledger_entries
     (agent_code, entry_type, points, listing_id, listing_kind, referred_user_id, note)
   VALUES ('BNBASHA1','earn',400,'44444444-4444-4444-4444-444444444444','property',
           '11111111-1111-1111-1111-111111111111','self');`,
  'own listing');

await mustReject('ledger rows cannot be updated',
  `UPDATE referral.ledger_entries SET points = 99999 WHERE agent_code='BNBASHA1';`,
  'append-only');

await mustReject('ledger rows cannot be deleted',
  `DELETE FROM referral.ledger_entries WHERE agent_code='BNBASHA1';`,
  'append-only');

await mustReject('cannot withdraw more than the balance',
  `INSERT INTO referral.withdrawals (id, agent_code, points)
     VALUES ('55555555-5555-5555-5555-555555555555','BNBASHA1',900);
   INSERT INTO referral.ledger_entries
     (agent_code, entry_type, points, withdrawal_id, note)
   VALUES ('BNBASHA1','withdrawal',-900,'55555555-5555-5555-5555-555555555555','cash out');`,
  'balance of');

await mustReject('an earn cannot be negative',
  `INSERT INTO referral.ledger_entries
     (agent_code, entry_type, points, listing_id, listing_kind, note)
   VALUES ('BNBASHA1','earn',-400,'66666666-6666-6666-6666-666666666666','property','neg');`,
  'earn_is_positive');

await mustReject('an award must name its listing',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, note)
   VALUES ('BNBASHA1','earn',400,'no listing');`,
  'award_names_its_listing');

await check('a reversal appends rather than erasing', async () => {
  await db.exec(`
    INSERT INTO referral.ledger_entries
      (agent_code, entry_type, points, listing_id, listing_kind, note)
    VALUES ('BNBASHA1','reversal',-400,'33333333-3333-3333-3333-333333333333',
            'property','Listing withdrawn after approval');`);
  const r = await db.query(
    `SELECT balance_points, lifetime_earned_points, approved_listings
       FROM referral.agent_balances WHERE code='BNBASHA1'`);
  const { balance_points, lifetime_earned_points, approved_listings } = r.rows[0];
  if (Number(balance_points) !== 0) throw new Error(`balance ${balance_points}, want 0`);
  if (Number(lifetime_earned_points) !== 400) throw new Error(`lifetime ${lifetime_earned_points}`);
  if (Number(approved_listings) !== 1) throw new Error(`rows still ${approved_listings}`);
});

// --- a removed / unapproved agent stops earning ----------------------------
await db.exec(`
  INSERT INTO identity.users (id, phone, full_name, role)
    VALUES ('77777777-7777-7777-7777-777777777777','+919845000003','Blocked Bob','agent');
  INSERT INTO referral.agents (code, user_id, agent_name, is_approved, is_removed)
    VALUES ('BNBBOB1','77777777-7777-7777-7777-777777777777','Blocked Bob', TRUE, TRUE);`);

await mustReject('a removed agent cannot earn',
  `INSERT INTO referral.ledger_entries
     (agent_code, entry_type, points, listing_id, listing_kind, note)
   VALUES ('BNBBOB1','earn',400,'88888888-8888-8888-8888-888888888888','property','x');`,
  'is removed');

// --- listing rules ---------------------------------------------------------
await check('a draft listing may be saved without a price', async () => {
  await db.exec(`
    INSERT INTO estate.listings
      (listing_code, posted_by_user_id, purpose, status, title, locality_public,
       city, state, property_type, relationship)
    VALUES ('PROP-2026-0002','22222222-2222-2222-2222-222222222222','sale','draft',
            'Half-filled draft','Gokul Road','Hubballi','Karnataka','villa','owner');`);
});

await mustReject('a published sale listing cannot have no price',
  `INSERT INTO estate.listings
     (listing_code, posted_by_user_id, purpose, status, title, locality_public,
      city, state, property_type, relationship)
   VALUES ('PROP-2026-0003','22222222-2222-2222-2222-222222222222','sale','published',
           'No price','Gokul Road','Hubballi','Karnataka','villa','owner');`,
  'listing_has_a_price');

await check('a ₹4.5 crore price survives the round trip', async () => {
  const paise = 45000000000n; // ₹4,50,00,000 — overflows INT4
  await db.exec(`
    INSERT INTO estate.listings
      (listing_code, posted_by_user_id, purpose, status, title, locality_public,
       city, state, property_type, relationship, sale_price_paise)
    VALUES ('PROP-2026-0004','22222222-2222-2222-2222-222222222222','sale','published',
            'Villa','Gokul Road','Hubballi','Karnataka','villa','owner', ${paise});`);
  const r = await db.query(
    `SELECT sale_price_paise FROM estate.listings WHERE listing_code='PROP-2026-0004'`);
  if (BigInt(r.rows[0].sale_price_paise) !== paise) throw new Error(`got ${r.rows[0].sale_price_paise}`);
});

await mustReject('only one cover photo per listing',
  `INSERT INTO estate.listing_media (listing_id, kind, url, is_cover)
   SELECT id,'photo','a.jpg',TRUE FROM estate.listings WHERE listing_code='PROP-2026-0004';
   INSERT INTO estate.listing_media (listing_id, kind, url, is_cover)
   SELECT id,'photo','b.jpg',TRUE FROM estate.listings WHERE listing_code='PROP-2026-0004';`,
  'duplicate key');

await mustReject('settings cannot grow a second row',
  `INSERT INTO referral.settings (id) VALUES (FALSE);`, '');

await mustReject('a malformed pincode is refused',
  `INSERT INTO geo.pincodes (pincode, district, state) VALUES ('0123','X','Y');`, '');

console.log(`\n${ok.length} passed`);
ok.forEach((n) => console.log('  ✓ ' + n));
if (bad.length) {
  console.log(`\n${bad.length} FAILED`);
  bad.forEach((n) => console.log('  ✗ ' + n));
  process.exit(1);
}
console.log('\nAll checks passed.');
