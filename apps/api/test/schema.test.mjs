/**
 * Database rules that cost money if they are wrong.
 *
 * Runs the checked-in Drizzle migrations against an empty PGlite database,
 * then exercises the migrated constraints and triggers. No Docker or developer
 * database is required.
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';

const db = new PGlite({ extensions: { pg_trgm } });
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../db/migrations');
await migrate(drizzle(db), { migrationsFolder });
console.log('✓ migrations apply to an empty database');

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

// --- sellers ---------------------------------------------------------------
// A seller row is what an approved application grants: the only thing that may
// register pincodes and sell materials. The rules below are what the code
// relies on rather than re-checks.

await db.exec(`
  INSERT INTO identity.seller_applications (id, user_id, reference_number, status, submitted_at)
  VALUES ('33333333-3333-3333-3333-333333333333',
          '22222222-2222-2222-2222-222222222222',
          'BNB-SELLER-0001', 'approved', now());
`);

const APPLICATION = `'33333333-3333-3333-3333-333333333333'`;
const RAVI = `'22222222-2222-2222-2222-222222222222'`;

await check('an approved application grants a seller', async () => {
  await db.exec(
    `INSERT INTO identity.sellers (id, user_id, application_id, business_name, gstin)
     VALUES ('44444444-4444-4444-4444-444444444444', ${RAVI}, ${APPLICATION},
             'Sterling Materials LLP', '29AAAAA0000A1Z5');`);
  const r = await db.query(`SELECT status, commission_bp FROM identity.sellers WHERE user_id=${RAVI}`);
  if (r.rows[0].status !== 'active') throw new Error('a new seller should be active');
  // Not defaulted on purpose: a rate invented in a schema file bills real
  // people. Nothing may be sold until an admin sets one.
  if (r.rows[0].commission_bp !== null) throw new Error('commission should start unset');
});

// This is what makes approving twice safe. The insert is `on conflict do
// nothing`, so without the constraint an application approved, sent back and
// approved again would grant a second seller and a second commission rate.
await mustReject('one account cannot become two sellers',
  `INSERT INTO identity.sellers (user_id, application_id, business_name)
   VALUES (${RAVI}, ${APPLICATION}, 'Sterling Again');`, 'duplicate key');

await mustReject('a commission over 100% is refused',
  `UPDATE identity.sellers SET commission_bp = 10001 WHERE user_id = ${RAVI};`,
  'sellers_commission_bp_check');

await check('a commission of nothing is allowed, because free is a rate', async () => {
  await db.exec(`UPDATE identity.sellers SET commission_bp = 0 WHERE user_id = ${RAVI};`);
});

// A seller with orders behind it must not vanish under them.
await mustReject('a seller cannot be deleted out from under its account',
  `DELETE FROM identity.users WHERE id = ${RAVI};`, 'violates foreign key');

const SELLER = `'44444444-4444-4444-4444-444444444444'`;

await check('a seller serves many pincodes, and a pincode many sellers', async () => {
  await db.exec(
    `INSERT INTO identity.seller_pincodes (seller_id, pincode)
     VALUES (${SELLER}, '580020'), (${SELLER}, '580029'), (${SELLER}, '560001');`);
  const r = await db.query(
    `SELECT count(*)::int AS n FROM identity.seller_pincodes WHERE seller_id = ${SELLER}`);
  if (r.rows[0].n !== 3) throw new Error('expected three pincodes');
});

await mustReject('the same pincode cannot be registered twice by one seller',
  `INSERT INTO identity.seller_pincodes (seller_id, pincode) VALUES (${SELLER}, '580020');`,
  'duplicate key');

// 000000 and 012345 are not pincodes. A buyer's location decides what they see,
// so a malformed one here silently hides a seller from everybody.
await mustReject('a six-digit-looking string that is not a pincode is refused',
  `INSERT INTO identity.seller_pincodes (seller_id, pincode) VALUES (${SELLER}, '012345');`,
  'seller_pincodes_pincode_check');

// --- offers ----------------------------------------------------------------
// A product is what a thing is; an offer is what one seller charges for it.
// The rules here are what stops two prices existing for the same thing from
// the same shop.

await db.exec(`
  -- Brands are a curated list and products reference it, so the brand has to
  -- exist before the product does.
  INSERT INTO catalogue.brands (slug, name) VALUES ('ultratech', 'UltraTech')
    ON CONFLICT (slug) DO NOTHING;

  INSERT INTO catalogue.skus (id, sku_code, name, category, brand, unit, gst_rate_bp)
  VALUES ('55555555-5555-5555-5555-555555555555', 'mat-901', 'OPC 53 Cement',
          'cement', 'ultratech', 'bag', 2800);
`);

const CEMENT = `'55555555-5555-5555-5555-555555555555'`;

await check('the platform can stock a product with no seller behind it', async () => {
  await db.exec(
    `INSERT INTO catalogue.offers (sku_id, seller_id, price_paise, min_order_qty)
     VALUES (${CEMENT}, NULL, 38000, 5);`);
  const r = await db.query(
    `SELECT price_paise, seller_id FROM catalogue.offers WHERE sku_id = ${CEMENT}`);
  if (Number(r.rows[0].price_paise) !== 38000) throw new Error('price did not survive');
  if (r.rows[0].seller_id !== null) throw new Error('platform stock should have no seller');
});

// Postgres treats nulls as distinct, so the ordinary unique index does not
// cover platform stock — a second null-seller row would sit there happily and
// the browse query would return the same bag of cement twice at two prices.
await mustReject('the platform cannot stock the same product twice',
  `INSERT INTO catalogue.offers (sku_id, seller_id, price_paise)
   VALUES (${CEMENT}, NULL, 41000);`, 'duplicate key');

await check('a seller may stock the same product at his own price', async () => {
  await db.exec(
    `INSERT INTO catalogue.offers (sku_id, seller_id, price_paise)
     VALUES (${CEMENT}, ${SELLER}, 36500);`);
  const r = await db.query(
    `SELECT count(*)::int AS n FROM catalogue.offers WHERE sku_id = ${CEMENT}`);
  if (r.rows[0].n !== 2) throw new Error('expected the platform and the seller');
});

await mustReject('one seller cannot hold two prices for one product',
  `INSERT INTO catalogue.offers (sku_id, seller_id, price_paise)
   VALUES (${CEMENT}, ${SELLER}, 35000);`, 'duplicate key');

await mustReject('an offer of nothing is refused',
  `INSERT INTO catalogue.offers (sku_id, price_paise) VALUES (${CEMENT}, 0);`,
  'offers_price_paise_check');

await mustReject('a minimum order of nothing is refused',
  `UPDATE catalogue.offers SET min_order_qty = 0 WHERE sku_id = ${CEMENT};`,
  'offers_min_order_qty_check');

// Free delivery is 0. No delivery terms at all is null, and means the platform
// default still applies — the two are different answers, and a seller who
// delivers free must not silently be charged the platform's flat fee.
await check('free delivery and no delivery terms are different answers', async () => {
  await db.exec(`UPDATE identity.sellers SET delivery_fee_paise = 0 WHERE id = ${SELLER};`);
  const r = await db.query(`SELECT delivery_fee_paise FROM identity.sellers WHERE id = ${SELLER}`);
  if (Number(r.rows[0].delivery_fee_paise) !== 0) throw new Error('free delivery did not stick');
});

// Delivery terms belong to the seller, not to each product: an order carries
// one seller and must therefore have one delivery charge. Terms per product
// would let a basket of two of his own products disagree with itself.
await mustReject('a product cannot carry its own delivery fee',
  `UPDATE catalogue.offers SET delivery_fee_paise = 5000 WHERE sku_id = ${CEMENT};`,
  'delivery_fee_paise');

await mustReject('a negative delivery fee is refused',
  `UPDATE identity.sellers SET delivery_fee_paise = -1 WHERE id = ${SELLER};`,
  'sellers_delivery_fee_check');

await mustReject('a product cannot be deleted while somebody is selling it',
  `DELETE FROM catalogue.skus WHERE id = ${CEMENT};`, 'foreign key constraint');

// --- the payout ledger -----------------------------------------------------
// What a seller is owed is the sum of these rows. If one can be edited, the
// sum stops meaning anything and nothing afterwards can say what it once said.

await db.exec(`
  INSERT INTO orders.orders
    (id, order_code, user_id, seller_id, delivery_name, delivery_phone, delivery_pincode,
     delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise, total_paise)
  VALUES ('66666666-6666-6666-6666-666666666666', 'BNB-2026-000001', ${RAVI}, ${SELLER},
          'Ravi', '9845000002', '580020', '12 Vidyanagar', 'Tomorrow', 365000, 102200, 15000, 482200);
`);

const ORDER = `'66666666-6666-6666-6666-666666666666'`;

await check('a sale records what the seller is owed and what we kept', async () => {
  await db.exec(
    `INSERT INTO payouts.ledger_entries
       (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
     VALUES (${SELLER}, 'sale', 473075, 482200, 9125, ${ORDER}, 'Order BNB-2026-000001');`);
  const r = await db.query(
    `SELECT sum(amount_paise)::bigint AS balance FROM payouts.ledger_entries WHERE seller_id = ${SELLER}`);
  if (Number(r.rows[0].balance) !== 473075) throw new Error('balance is not the sum of the rows');
});

// A webhook that arrives twice, or a retry after a timeout, would otherwise
// credit the seller twice for one order — quietly, and in his favour.
await mustReject('one order cannot be paid into the ledger twice',
  `INSERT INTO payouts.ledger_entries
     (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
   VALUES (${SELLER}, 'sale', 473075, 482200, 9125, ${ORDER}, 'again');`, 'duplicate key');

await mustReject('a sale that cannot name its order is refused',
  `INSERT INTO payouts.ledger_entries (seller_id, entry_type, amount_paise, note)
   VALUES (${SELLER}, 'sale', 1000, 'from nowhere');`, 'payouts_sale_names_its_order');

await mustReject('a payout that adds to the balance is refused',
  `INSERT INTO payouts.ledger_entries (seller_id, entry_type, amount_paise, note)
   VALUES (${SELLER}, 'payout', 5000, 'paid out');`, 'payouts_payout_is_negative');

await mustReject('the platform cannot keep more than the customer paid',
  `INSERT INTO payouts.ledger_entries
     (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
   VALUES (${SELLER}, 'sale', 1, 1000, 2000, NULL, 'greedy');`, 'payouts_commission_within_gross');

await mustReject('a correction nobody explained is refused',
  `INSERT INTO payouts.ledger_entries (seller_id, entry_type, amount_paise, note)
   VALUES (${SELLER}, 'adjustment', -500, 'oops');`, 'payouts_adjustment_says_why');

await check('paying a seller lowers the balance rather than editing it', async () => {
  await db.exec(
    `INSERT INTO payouts.ledger_entries (seller_id, entry_type, amount_paise, note)
     VALUES (${SELLER}, 'payout', -473075, 'Settled by bank transfer');`);
  const r = await db.query(
    `SELECT sum(amount_paise)::bigint AS balance FROM payouts.ledger_entries WHERE seller_id = ${SELLER}`);
  if (Number(r.rows[0].balance) !== 0) throw new Error('balance did not return to nil');
});

await mustReject('a ledger entry cannot be edited',
  `UPDATE payouts.ledger_entries SET amount_paise = 999999 WHERE seller_id = ${SELLER};`,
  'append-only');

await mustReject('a ledger entry cannot be deleted',
  `DELETE FROM payouts.ledger_entries WHERE seller_id = ${SELLER};`, 'append-only');

// --- multi-level staff roles & marketplace account blocks ------------------

await check('a staff member can hold multiple distinct console roles', async () => {
  await db.exec(`
    INSERT INTO identity.staff_roles (user_id, staff_role) VALUES
      (${RAVI}, 'verifier'),
      (${RAVI}, 'moderator');
  `);
  const r = await db.query(
    `SELECT count(*)::int AS n FROM identity.staff_roles WHERE user_id = ${RAVI}`,
  );
  if (r.rows[0].n !== 2) throw new Error(`expected 2 staff roles, got ${r.rows[0].n}`);
});

await mustReject(
  'unknown staff role is rejected',
  `INSERT INTO identity.staff_roles (user_id, staff_role) VALUES (${RAVI}, 'god');`,
  'staff_roles_role_check',
);

await mustReject(
  'duplicate staff role for the same user is rejected',
  `INSERT INTO identity.staff_roles (user_id, staff_role) VALUES (${RAVI}, 'verifier');`,
  'duplicate key',
);

await mustReject(
  'blocking an account without a reason is rejected',
  `UPDATE identity.users SET blocked_at = now() WHERE id = ${RAVI};`,
  'users_blocked_pair_check',
);

await mustReject(
  'blocking an account with a too-short reason is rejected',
  `UPDATE identity.users SET blocked_at = now(), blocked_reason = 'no' WHERE id = ${RAVI};`,
  'users_blocked_reason_check',
);

await check('blocking an account with a valid reason succeeds and can be cleared', async () => {
  await db.exec(`
    UPDATE identity.users
    SET blocked_at = now(), blocked_reason = 'Spam listings reported', blocked_by = '11111111-1111-1111-1111-111111111111'
    WHERE id = ${RAVI};
  `);
  const r = await db.query(`SELECT blocked_reason FROM identity.users WHERE id = ${RAVI}`);
  if (r.rows[0].blocked_reason !== 'Spam listings reported') {
    throw new Error('blocked_reason did not persist');
  }
  await db.exec(`
    UPDATE identity.users
    SET blocked_at = NULL, blocked_reason = NULL, blocked_by = NULL
    WHERE id = ${RAVI};
  `);
});

// --- migrations that production has already had ------------------------------
// Production got the Sheet1 categories and providers.also_categories from a branch before these
// files reached main. The migrator still runs them once there (their timestamps are newer than
// the last one applied), so running them again must leave the database exactly as it was.

await check('the Sheet1 category and also_categories migrations change nothing when run again', async () => {
  const shape = async () => JSON.stringify({
    categories: (await db.query('SELECT count(*)::int AS n FROM trades.service_categories')).rows,
    definitions: (await db.query('SELECT count(*)::int AS n FROM trades.service_definitions')).rows,
    columns: (await db.query(`SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'trades' AND table_name = 'providers' AND column_name = 'also_categories'`)).rows,
    indexes: (await db.query(`SELECT indexname FROM pg_indexes
      WHERE schemaname = 'trades' AND tablename = 'providers' ORDER BY 1`)).rows,
    constraints: (await db.query(`SELECT conname FROM pg_constraint
      WHERE conname = 'providers_also_categories_check'`)).rows,
  });
  const before = await shape();
  for (const tag of ['0055_sheet1_service_categories', '0056_provider_also_categories', '0070_sheet1_construction_contractors']) {
    const sql = readFileSync(join(migrationsFolder, `${tag}.sql`), 'utf8');
    for (const statement of sql.split('--> statement-breakpoint')) await db.exec(statement);
  }
  if ((await shape()) !== before) throw new Error('running the migrations again changed the database');
});

console.log(`\n${ok.length} passed`);
ok.forEach((n) => console.log('  ✓ ' + n));
if (bad.length) {
  console.log(`\n${bad.length} FAILED`);
  bad.forEach((n) => console.log('  ✗ ' + n));
  process.exit(1);
}
console.log('\nAll checks passed.');
