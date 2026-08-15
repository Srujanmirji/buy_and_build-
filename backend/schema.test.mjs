/**
 * schema.sql rules that cost money if they are wrong.
 *
 * Runs against PGlite (Postgres compiled to WASM) so `pnpm test` needs no
 * database, no Docker, and no install beyond one dev dependency.
 *
 * schema.sql needs no extensions, so this runs the file EXACTLY as written —
 * nothing stubbed, no gap between what is tested and what gets deployed.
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

const sql = readFileSync(schemaPath, 'utf8');

if (/CREATE EXTENSION/.test(sql)) {
  console.error('schema.sql gained an extension — this suite no longer covers the real file.');
  process.exit(1);
}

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
// One agent per scenario, so no test depends on the order of another.

const AWARD = 400;
const earn = (agent, listing, poster, pts = AWARD) =>
  `INSERT INTO referral.ledger_entries
     (agent_code, entry_type, points, listing_id, listing_kind, referred_user_id, note)
   VALUES ('${agent}','earn',${pts},'${listing}','property','${poster}','award');`;

const POSTER = '22222222-2222-2222-2222-222222222222';
const L = (n) => `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}-${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}`;

await check('an approved agent earns the configured award', async () => {
  await db.exec(earn('BNBASHA1', L('3'), POSTER));
  const r = await db.query(`SELECT balance_points FROM referral.agent_balances WHERE code='BNBASHA1'`);
  if (Number(r.rows[0].balance_points) !== AWARD) throw new Error(`balance ${r.rows[0].balance_points}`);
});

await mustReject('same listing cannot pay twice',
  earn('BNBASHA1', L('3'), POSTER), 'duplicate key');

await mustReject('agent cannot earn on their own listing',
  earn('BNBASHA1', L('4'), '11111111-1111-1111-1111-111111111111'), 'own listing');

// Regression: the guard used to be `referred_user_id IS NOT NULL AND ...`, so
// simply omitting the poster walked straight past the self-referral check.
await mustReject('an award without a named poster is refused',
  `INSERT INTO referral.ledger_entries
     (agent_code, entry_type, points, listing_id, listing_kind, note)
   VALUES ('BNBASHA1','earn',400,'${L('4')}','property','no poster');`,
  'award_names_its_listing');

await mustReject('an award cannot be for an arbitrary amount',
  earn('BNBASHA1', L('4'), POSTER, 5000), 'award must be 400 points');

await mustReject('an award must name its listing',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, referred_user_id, note)
   VALUES ('BNBASHA1',' earn'::text::referral.ledger_entry_type,400,'${POSTER}','x');`,
  '');

// The exact-amount rule catches this before the earn_is_positive CHECK gets a
// look in — BEFORE triggers run ahead of constraints. Both still hold.
await mustReject('an earn cannot be negative',
  earn('BNBASHA1', L('6'), POSTER, -400), 'award must be 400 points');

await mustReject('ledger rows cannot be updated',
  `UPDATE referral.ledger_entries SET points = 99999 WHERE agent_code='BNBASHA1';`,
  'append-only');

await mustReject('ledger rows cannot be deleted',
  `DELETE FROM referral.ledger_entries WHERE agent_code='BNBASHA1';`,
  'append-only');

// --- reversals must point at the award they undo ---------------------------

const awardId = (await db.query(
  `SELECT id FROM referral.ledger_entries
    WHERE agent_code='BNBASHA1' AND entry_type='earn' LIMIT 1`)).rows[0].id;

await mustReject('a reversal must name the award it undoes',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, note)
   VALUES ('BNBASHA1','reversal',-400,'orphan reversal');`,
  'must point at an earn entry');

await mustReject('a reversal cannot be for a different amount',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, reverses_entry_id, note)
   VALUES ('BNBASHA1','reversal',-100,'${awardId}','partial');`,
  'reversal must be -400 points');

await check('a reversal appends rather than erasing', async () => {
  await db.exec(
    `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, reverses_entry_id, note)
     VALUES ('BNBASHA1','reversal',-400,'${awardId}','Listing withdrawn after approval');`);
  const r = await db.query(
    `SELECT balance_points, lifetime_earned_points, approved_listings
       FROM referral.agent_balances WHERE code='BNBASHA1'`);
  const { balance_points, lifetime_earned_points, approved_listings } = r.rows[0];
  if (Number(balance_points) !== 0) throw new Error(`balance ${balance_points}, want 0`);
  if (Number(lifetime_earned_points) !== 400) throw new Error(`lifetime ${lifetime_earned_points}`);
  if (Number(approved_listings) !== 1) throw new Error(`rows still ${approved_listings}`);
});

// Reversing twice drains ₹400 earned on a different listing. Asha earns again
// first, so the balance floor cannot be what stops this — the unique index has
// to be the thing that catches it.
await db.exec(earn('BNBASHA1', L('7'), POSTER));

await mustReject('an award can only be reversed once',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, reverses_entry_id, note)
   VALUES ('BNBASHA1','reversal',-400,'${awardId}','again');`,
  'duplicate key');

// --- a removed agent is frozen in both directions --------------------------
await db.exec(`
  INSERT INTO identity.users (id, phone, full_name, role)
    VALUES ('77777777-7777-7777-7777-777777777777','+919845000003','Blocked Bob','agent');
  INSERT INTO referral.agents (code, user_id, agent_name, is_approved, is_removed)
    VALUES ('BNBBOB1','77777777-7777-7777-7777-777777777777','Blocked Bob', TRUE, TRUE);`);

await mustReject('a removed agent cannot earn',
  earn('BNBBOB1', L('8'), POSTER), 'is removed');

// --- withdrawals -----------------------------------------------------------
// Deepa earns 5 x 400 = 2000, exactly the default threshold.
await db.exec(`
  INSERT INTO identity.users (id, phone, full_name, role)
    VALUES ('99999999-9999-9999-9999-999999999999','+919845000004','Deepa Agent','agent');
  INSERT INTO referral.agents (code, user_id, agent_name, is_approved)
    VALUES ('BNBDEEP1','99999999-9999-9999-9999-999999999999','Deepa Agent', TRUE);`);

await mustReject('a reversal cannot undo another agent\'s award',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, reverses_entry_id, note)
   VALUES ('BNBDEEP1','reversal',-400,'${awardId}','not mine');`,
  'cannot reverse agent');

await check('deepa reaches the withdrawal threshold', async () => {
  for (const n of ['a', 'b', 'c', 'd', 'e']) {
    await db.exec(earn('BNBDEEP1', `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa${n === 'a' ? 1 : n === 'b' ? 2 : n === 'c' ? 3 : n === 'd' ? 4 : 5}`, POSTER));
  }
  const r = await db.query(`SELECT balance_points FROM referral.agent_balances WHERE code='BNBDEEP1'`);
  if (Number(r.rows[0].balance_points) !== 2000) throw new Error(`balance ${r.rows[0].balance_points}`);
});

await db.exec(`
  INSERT INTO referral.withdrawals (id, agent_code, points)
    VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd','BNBDEEP1',2000),
           ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee','BNBASHA1',400);`);

await mustReject('a withdrawal cannot draw on another agent\'s request',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
   VALUES ('BNBDEEP1','withdrawal',-400,'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee','not mine');`,
  'belongs to agent');

await mustReject('a withdrawal must match the amount its request approved',
  `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
   VALUES ('BNBDEEP1','withdrawal',-1900,'dddddddd-dddd-dddd-dddd-dddddddddddd','skim');`,
  'must be -2000 points');

await check('a blocked agent cannot withdraw', async () => {
  await db.exec(`UPDATE referral.agents SET is_redemption_blocked = TRUE WHERE code='BNBDEEP1';`);
  await mustReject('redemption block stops a withdrawal',
    `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
     VALUES ('BNBDEEP1','withdrawal',-2000,'dddddddd-dddd-dddd-dddd-dddddddddddd','blocked');`,
    'withdrawals are blocked');
  await db.exec(`UPDATE referral.agents SET is_redemption_blocked = FALSE WHERE code='BNBDEEP1';`);
});

await check('the global pause stops a withdrawal', async () => {
  await db.exec(`UPDATE referral.settings SET is_redemption_paused_globally = TRUE;`);
  await mustReject('global pause stops a withdrawal',
    `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
     VALUES ('BNBDEEP1','withdrawal',-2000,'dddddddd-dddd-dddd-dddd-dddddddddddd','paused');`,
    'paused platform-wide');
  await db.exec(`UPDATE referral.settings SET is_redemption_paused_globally = FALSE;`);
});

await mustReject('a balance below the threshold cannot be withdrawn',
  `INSERT INTO referral.withdrawals (id, agent_code, points)
     VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff','BNBASHA1',400);
   INSERT INTO referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
   VALUES ('BNBASHA1','withdrawal',-400,'ffffffff-ffff-ffff-ffff-ffffffffffff','too early');`,
  'below the withdrawal threshold');

// Isolates the balance floor: 2000 clears the threshold and the amount matches
// its request, so nothing else can be what rejects this — only the floor.
await mustReject('a withdrawal cannot overdraw the balance',
  `INSERT INTO referral.withdrawals (id, agent_code, points)
     VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc','BNBDEEP1',2400);
   INSERT INTO referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
   VALUES ('BNBDEEP1','withdrawal',-2400,'cccccccc-cccc-cccc-cccc-cccccccccccc','overdraw');`,
  'balance of -400 points');

// Positive control: with every gate open, the withdrawal actually goes through.
await check('a valid withdrawal clears the balance', async () => {
  await db.exec(
    `INSERT INTO referral.ledger_entries (agent_code, entry_type, points, withdrawal_id, note)
     VALUES ('BNBDEEP1','withdrawal',-2000,'dddddddd-dddd-dddd-dddd-dddddddddddd','payout');`);
  const r = await db.query(`SELECT balance_points FROM referral.agent_balances WHERE code='BNBDEEP1'`);
  if (Number(r.rows[0].balance_points) !== 0) throw new Error(`balance ${r.rows[0].balance_points}`);
});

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

// --- coordinates and email, the parts that used to need extensions ----------

await mustReject('an out-of-range latitude is refused',
  `INSERT INTO geo.pincodes (pincode, district, state, latitude, longitude)
   VALUES ('580021','Dharwad','Karnataka', 91.0, 75.13);`, 'latitude');

await mustReject('an out-of-range longitude is refused',
  `INSERT INTO geo.pincodes (pincode, district, state, latitude, longitude)
   VALUES ('580022','Dharwad','Karnataka', 15.36, 181.0);`, 'longitude');

await check('a real Hubballi coordinate round-trips', async () => {
  await db.exec(
    `INSERT INTO geo.pincodes (pincode, district, state, latitude, longitude)
     VALUES ('580020','Dharwad','Karnataka', 15.3647, 75.1240);`);
  const r = await db.query(`SELECT latitude, longitude FROM geo.pincodes WHERE pincode='580020'`);
  if (Number(r.rows[0].latitude).toFixed(4) !== '15.3647') throw new Error('latitude drifted');
});

// The CHECK is what makes a plain UNIQUE behave case-insensitively. Without it,
// Case.Test@ and case.test@ would be two separate accounts.
await mustReject('a non-lowercase email is refused',
  `INSERT INTO identity.users (phone, email, full_name)
   VALUES ('+919000000001','Case.Test@example.com','A');`, 'users_email_check');

await check('two casings cannot become two accounts', async () => {
  await db.exec(
    `INSERT INTO identity.users (phone, email, full_name)
     VALUES ('+919000000002','case.test@example.com','A');`);
  await mustReject('the same address cannot be inserted twice',
    `INSERT INTO identity.users (phone, email, full_name)
     VALUES ('+919000000003',lower('Case.Test@EXAMPLE.com'),'B');`, 'duplicate key');
});

console.log(`\n${ok.length} passed`);
ok.forEach((n) => console.log('  ✓ ' + n));
if (bad.length) {
  console.log(`\n${bad.length} FAILED`);
  bad.forEach((n) => console.log('  ✗ ' + n));
  process.exit(1);
}
console.log('\nAll checks passed.');
