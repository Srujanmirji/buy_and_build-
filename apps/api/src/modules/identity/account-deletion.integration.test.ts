import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { accountDeletionModules } from '../../account-deletion-modules.js';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from '../estate/listings/listings.repository.js';
import { EstateService } from '../estate/listings/listings.service.js';
import { ProjectsRepository } from '../estate/projects/projects.repository.js';
import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { countOpenOrders } from '../orders/account-erasure.js';
import { unpaidSellerBalancePaise } from '../payouts/account-erasure.js';
import { RevealsRepository } from '../reveals/reveals.repository.js';
import { RevealsService } from '../reveals/reveals.service.js';
import { TradesRepository } from '../trades/trades.repository.js';
import { TradesService } from '../trades/trades.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { AccountDeletionService, type AccountDeletionModules } from './account-deletion.service.js';
import { IdentityRepository } from './identity.repository.js';
import { IdentityService } from './identity.service.js';

/**
 * Deleting an account against real migrations, because "all or nothing" and
 * "the other modules' rows change too" are only true of a real transaction.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

/**
 * The modules are the API's own list (account-deletion-modules.ts), so a new
 * eraser is tested here without anyone remembering to add it. `overrides`
 * may be a function of that list, to add to it.
 */
async function setup(
  overrides:
    | Partial<AccountDeletionModules>
    | ((modules: AccountDeletionModules) => Partial<AccountDeletionModules>) = {},
) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  // The "access token" is the number it proves, so a test can sign in as anyone.
  const identityRepository = new IdentityRepository(db as never);
  const identity = new IdentityService(identityRepository, async (token) => token);
  const signIn = async (phone: string) => {
    const session = await identity.verifyMsg91AndCreateSession({
      accessToken: phone,
      rememberMe: true,
    });
    return { id: session.response.user.id, token: session.sessionToken };
  };

  const estate = new EstateService(new EstateRepository(db as never));
  const trades = new TradesService(new TradesRepository(db as never));
  const reveals = new RevealsService(
    new RevealsRepository(db as never),
    {
      listing: estate,
      provider: trades,
      project: { findContactSubject: async () => null, listCodesPostedBy: async () => [] },
    },
    new NotificationsService(new NotificationsRepository()),
    // Blocking is not under test here.
    { isBlocked: async () => false, blockedBy: async () => [] },
    { isRegisteredProfessional: async () => false },
    { monthlyRevealAllowance: async () => 5 },
  );

  const removed: string[] = [];
  const forgotten: string[] = [];
  const modules = accountDeletionModules(
    db as never,
    {
      removeFile: async (key) => {
        removed.push(key);
      },
      onFileRemovalFailed: () => {},
    },
    new NotificationsService(new NotificationsRepository()),
    async (listingCode) => void forgotten.push(listingCode),
  );
  const deletion = new AccountDeletionService(identity, identityRepository, {
    ...modules,
    ...(typeof overrides === 'function' ? overrides(modules) : overrides),
  });

  const post = async (ownerId: string, secondaryPhone?: string) => {
    const listing = await estate.submit(
      {
        title: '2 BHK near Vidyanagar',
        purpose: 'rent',
        propertyType: 'apartment',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
        relationship: 'owner',
        monthlyRentPaise: 15_000_00,
        secondaryPhone,
      },
      ownerId,
    );
    await pg.query(`update estate.listings set status = 'published', published_at = now()`);
    return listing;
  };

  return { db, pg, identity, identityRepository, signIn, reveals, deletion, post, removed, forgotten };
}

async function insertProject(pg: PGlite, n: number, userId: string, status: string) {
  await pg.query(
    `insert into estate.builders (slug, name, managed_by_user_id) values ($1, 'Builder', $2) on conflict do nothing`,
    [`builder-${n}`, userId],
  );
  const { rows } = await pg.query<{ id: string }>(
    `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status,
       rera_number, rera_state, rera_verified_at, name, locality_public, city, state, published_at)
     select $1, id, $2, $3, 'under_construction', 'PRM/KA/RERA/1', 'Karnataka', now(), 'Towers', 'Vidyanagar',
       'Hubballi', 'Karnataka', now()
     from estate.builders where managed_by_user_id = $2 returning id`,
    [`PRJ-2026-00090${n}`, userId, status],
  );
  return rows[0]!.id;
}

async function insertProvider(pg: PGlite, userId: string) {
  const { rows } = await pg.query<{ id: string }>(
    `insert into trades.providers (listing_code, posted_by_user_id, business_name, category, city, locality, status)
     values ($1, $2, 'Local repairs', 'plumbers', 'Hubballi', 'Vidyanagar', 'published') returning id`,
    [`SRV-${userId.slice(0, 8)}`, userId],
  );
  return rows[0]!.id;
}

const OWNER = '+919800000101';
const BUYER = '+919800000102';

test('the deleted owner’s archived listings are purged from the public-read cache after the commit', async () => {
  const { signIn, deletion, post, forgotten } = await setup();
  const owner = await signIn(OWNER);
  const listing = await post(owner.id);

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  assert.deepEqual(forgotten, [listing.listingCode]);
});

test('a deleted owner’s number leaves the reveals other people hold, and the listing comes down', async () => {
  const { pg, signIn, reveals, deletion, post } = await setup();
  const owner = await signIn(OWNER);
  const buyer = await signIn(BUYER);
  const listing = await post(owner.id);
  await reveals.reveal({
    userId: buyer.id,
    subjectType: 'listing',
    subjectCode: listing.listingCode,
  });
  assert.equal((await reveals.history(buyer.id))[0]?.phone, OWNER);

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  assert.deepEqual(await reveals.history(buyer.id), []);
  const { rows } = await pg.query<{ status: string }>('select status from estate.listings');
  assert.equal(rows[0]?.status, 'archived');
  const all = await pg.query<{ phone: string }>('select phone from reveals.contact_reveals');
  assert.ok(all.rows.every((row) => row.phone !== OWNER));
});

test('a deleted owner’s private address and unit number leave their published listings', async () => {
  const { pg, signIn, deletion, post } = await setup();
  const owner = await signIn(OWNER);
  await post(owner.id);
  await pg.query(
    `update estate.listings set exact_address_private = '12 Example Road', unit_no_private = 'B-404'`,
  );

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  const { rows } = await pg.query(
    'select status, exact_address_private, unit_no_private from estate.listings',
  );
  assert.deepEqual(rows, [
    { status: 'archived', exact_address_private: null, unit_no_private: null },
  ]);
});

test('a deleted person’s number leaves every second-number copy: their listings, others’ listings and reveals', async () => {
  const { pg, signIn, reveals, deletion, post } = await setup();
  const RELATIVE = '+919800000103';
  const owner = await signIn(OWNER);
  const buyer = await signIn(BUYER);
  const friend = await signIn('+919800000104');
  const own = await post(owner.id, RELATIVE);
  // Someone else named the owner as their listing's second contact.
  const friends = await post(friend.id, OWNER);
  await reveals.reveal({ userId: buyer.id, subjectType: 'listing', subjectCode: own.listingCode });
  await reveals.reveal({
    userId: buyer.id,
    subjectType: 'listing',
    subjectCode: friends.listingCode,
  });
  const before = await pg.query<{ secondary_phone: string | null }>(
    'select secondary_phone from reveals.contact_reveals order by subject_code',
  );
  assert.deepEqual(before.rows.map((row) => row.secondary_phone).sort(), [OWNER, RELATIVE].sort());

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  const listings = await pg.query<{ code: string; secondary_phone: string | null }>(
    'select listing_code as code, secondary_phone from estate.listings',
  );
  assert.ok(listings.rows.every((row) => row.secondary_phone === null));
  const left = await pg.query<{
    subject_code: string;
    phone: string;
    secondary_phone: string | null;
  }>('select subject_code, phone, secondary_phone from reveals.contact_reveals');
  // The owner's own listing's reveal goes; the friend's stays, without the owner's number.
  assert.deepEqual(left.rows, [
    { subject_code: friends.listingCode, phone: '+919800000104', secondary_phone: null },
  ]);
});

test('a deleted buyer’s name and number leave the owner’s leads', async () => {
  const { signIn, reveals, deletion, post, identity } = await setup();
  const owner = await signIn(OWNER);
  const buyer = await signIn(BUYER);
  await identity.updateProfile(buyer.token, { fullName: 'Ravi' });
  const listing = await post(owner.id);
  await reveals.reveal({
    userId: buyer.id,
    subjectType: 'listing',
    subjectCode: listing.listingCode,
  });
  assert.equal((await reveals.received(owner.id))[0]?.buyerPhone, BUYER);

  await deletion.deleteAccount(buyer.token, { accessToken: BUYER });

  const leads = await reveals.received(owner.id);
  assert.equal(leads.length, 0);
  assert.doesNotMatch(JSON.stringify(leads), /Ravi|9800000102/);
});

test('a deleted buyer leaves no block behind, so their name leaves the owner’s Blocked people', async () => {
  const { pg, signIn, deletion } = await setup();
  const owner = await signIn(OWNER);
  const buyer = await signIn(BUYER);
  await pg.query(
    'insert into blocks.user_blocks (blocker_user_id, blocked_user_id, label) values ($1, $2, $3), ($2, $1, $4)',
    [owner.id, buyer.id, 'Ravi', 'Someone'],
  );

  await deletion.deleteAccount(buyer.token, { accessToken: BUYER });

  const left = await pg.query('select 1 from blocks.user_blocks');
  assert.equal(left.rows.length, 0);
});

test('old tokens stop working, and the number can sign up again as a new person', async () => {
  const { pg, signIn, identity, deletion } = await setup();
  const first = await signIn(BUYER);
  const second = await signIn(BUYER);

  await deletion.deleteAccount(first.token, { accessToken: BUYER });

  for (const token of [first.token, second.token]) {
    await assert.rejects(identity.requireUser(token), /expired|disabled/i);
  }
  const { rows } = await pg.query<{
    phone: string;
    full_name: string | null;
    disabled_at: Date | null;
  }>('select phone, full_name, disabled_at from identity.users where id = $1', [first.id]);
  assert.match(rows[0]!.phone, /^\+999\d{12}$/);
  assert.equal(rows[0]!.full_name, null);
  assert.ok(rows[0]!.disabled_at);
  // Not just revoked: the rows held the IP addresses they were used from.
  const sessionRows = await pg.query('select 1 from identity.sessions where user_id = $1', [
    first.id,
  ]);
  assert.equal(sessionRows.rows.length, 0);

  const again = await signIn(BUYER);
  assert.notEqual(again.id, first.id);
});

test('a second call is harmless', async () => {
  const { pg, signIn, identityRepository, deletion } = await setup();
  const buyer = await signIn(BUYER);
  await deletion.deleteAccount(buyer.token, { accessToken: BUYER });
  const before = await pg.query('select * from identity.users');

  // Retried with the same token: refused as signed out, nothing changed.
  await assert.rejects(
    deletion.deleteAccount(buyer.token, { accessToken: BUYER }),
    /expired|sign in/i,
  );
  // Run again underneath, as a racing request would: nothing left to erase.
  assert.equal(await identityRepository.eraseAccount(buyer.id, async () => []), null);

  assert.deepEqual((await pg.query('select * from identity.users')).rows, before.rows);
});

test('a code for another number deletes nothing', async () => {
  const { pg, signIn, deletion } = await setup();
  const buyer = await signIn(BUYER);

  await assert.rejects(
    deletion.deleteAccount(buyer.token, { accessToken: OWNER }),
    /different number/,
  );
  const { rows } = await pg.query<{ phone: string }>(
    'select phone from identity.users where id = $1',
    [buyer.id],
  );
  assert.equal(rows[0]?.phone, BUYER);
});

test('an undelivered order blocks deletion, before any code is spent', async () => {
  let codesChecked = 0;
  const { signIn, deletion, identity } = await setup({ countOpenOrders: async () => 1 });
  const buyer = await signIn(BUYER);
  const spy = identity.verifyFreshOtp.bind(identity);
  identity.verifyFreshOtp = async (...args) => {
    codesChecked += 1;
    return spy(...args);
  };

  const check = await deletion.check(buyer.token);
  assert.equal(check.canDelete, false);
  assert.equal(check.blockers[0]?.kind, 'open_order');
  // It may be stuck rather than slow, so the person is told who can end it.
  assert.equal(
    check.blockers[0]?.message,
    'You have 1 order that is still open. If it’s unpaid, the buyer can cancel it from their orders, or it’s cancelled automatically after 3 days. If it’s paid, wait for it to arrive, or contact support and we’ll cancel and refund it. If you sell, stop taking new orders first (mark your offers out of stock), so unpaid ones can clear.',
  );
  await assert.rejects(deletion.deleteAccount(buyer.token, { accessToken: BUYER }), /still open/);
  assert.equal(codesChecked, 0);
});

test('more than one undelivered order is counted in the message', async () => {
  const { signIn, deletion } = await setup({ countOpenOrders: async () => 2 });
  const buyer = await signIn(BUYER);

  const check = await deletion.check(buyer.token);
  assert.equal(
    check.blockers[0]?.message,
    'You have 2 orders that are still open. Unpaid ones can be cancelled by the buyer from their orders, or are cancelled automatically after 3 days. Paid ones must arrive first, or contact support and we’ll cancel and refund them. If you sell, stop taking new orders first (mark your offers out of stock), so unpaid ones can clear.',
  );
});

test('with nothing owed and nothing on its way, deletion is allowed', async () => {
  const { db, signIn, deletion } = await setup();
  const buyer = await signIn(BUYER);
  assert.deepEqual(await deletion.check(buyer.token), { canDelete: true, blockers: [] });

  // The seller side of each query, which a buyer-only account never reaches.
  const sellerId = randomUUID();
  assert.equal(await countOpenOrders(db as never, buyer.id, sellerId), 0);
  assert.equal(await unpaidSellerBalancePaise(db as never, sellerId), 0);
});

test('after a restore, re-erasing needs no code and erases the same things', async () => {
  // A restore brings back an account its owner already deleted. They proved
  // their number then; the script cannot ask them again.
  const { pg, signIn, deletion } = await setup();
  const buyer = await signIn(BUYER);

  assert.equal(await deletion.eraseRestored(buyer.id), true);

  const { rows } = await pg.query<{ phone: string; full_name: string | null }>(
    'select phone, full_name from identity.users where id = $1',
    [buyer.id],
  );
  assert.match(rows[0]!.phone, /^\+999\d{12}$/);
  const sessionRows = await pg.query('select 1 from identity.sessions where user_id = $1', [
    buyer.id,
  ]);
  assert.equal(sessionRows.rows.length, 0);
  assert.equal(await deletion.eraseRestored(buyer.id), false);
});

/** A service request with two attached files, as the upload route stores them. */
async function requestWithFiles(pg: PGlite, customerId: string) {
  const { rows } = await pg.query<{ id: string }>(
    `insert into trades.service_requests (customer_id, service_id, brief, pincode, address)
     values ($1, 'plumbers', 'Fix a leaking tap', '580021', 'House 12, Vidyanagar') returning id`,
    [customerId],
  );
  await pg.query(
    `insert into trades.service_attachments (request_id, storage_key, file_name) values
       ($1, 'service_requests/tap.jpg', 'tap.jpg'), ($1, 'service_requests/bill.pdf', 'bill.pdf')`,
    [rows[0]!.id],
  );
}

test('a deleted customer’s service files are removed once the deletion has committed', async () => {
  const { pg, signIn, deletion, removed } = await setup();
  const buyer = await signIn(BUYER);
  await requestWithFiles(pg, buyer.id);

  await deletion.deleteAccount(buyer.token, { accessToken: BUYER });

  assert.deepEqual([...removed].sort(), ['service_requests/bill.pdf', 'service_requests/tap.jpg']);
  const left = await pg.query('select 1 from trades.service_attachments');
  assert.equal(left.rows.length, 0);
});

test('if a later part of the deletion fails, nothing is erased and no file is removed', async () => {
  const { pg, signIn, deletion, removed } = await setup((modules) => ({
    erasers: [
      ...modules.erasers,
      async () => {
        throw new Error('the last module failed');
      },
    ],
  }));
  const buyer = await signIn(BUYER);
  await requestWithFiles(pg, buyer.id);

  await assert.rejects(
    deletion.deleteAccount(buyer.token, { accessToken: BUYER }),
    /the last module failed/,
  );

  assert.deepEqual(removed, [], 'a file is never removed for a deletion that rolled back');
  const left = await pg.query('select 1 from trades.service_attachments');
  assert.equal(left.rows.length, 2);
});

test('every module’s eraser runs, the catalogue’s included', async () => {
  const { pg, signIn, deletion } = await setup();
  const buyer = await signIn(BUYER);
  await pg.query(
    `insert into catalogue.brands (slug, name) values ('acme', 'Acme') on conflict do nothing`,
  );
  const { rows } = await pg.query<{ id: string }>(
    `insert into catalogue.skus (sku_code, name, brand, category, unit)
     values ('CEM-1', 'OPC 53', 'acme', 'cement', 'bag') returning id`,
  );
  await pg.query(
    `insert into catalogue.product_reports (sku_id, reporter_user_id, reason) values ($1, $2, 'wrong_info')`,
    [rows[0]!.id, buyer.id],
  );

  await deletion.deleteAccount(buyer.token, { accessToken: BUYER });

  const reports = await pg.query('select 1 from catalogue.product_reports');
  assert.equal(reports.rows.length, 0);
});

/** An order the account bought, as checkout stores it. */
async function placeOrder(pg: PGlite, buyerId: string, status: string, payment: string) {
  await pg.exec(
    `insert into geo.pincodes (pincode, district, state) values ('580020', 'DHARWAD', 'KARNATAKA') on conflict do nothing`,
  );
  const paid = payment === 'paid';
  const { rows } = await pg.query<{ id: string }>(
    `insert into orders.orders (user_id, order_code, status, delivery_name, delivery_phone,
       delivery_pincode, delivery_address, delivery_slot, subtotal_paise, gst_paise, delivery_paise,
       total_paise, payment_status, gateway_order_id, gateway_payment_id, paid_at)
     values ($1, $2, $3, 'Asha', '9800000102', '580020', 'Dharwad', 'morning',
       100000, 18000, 0, 118000, $4, 'cf_1', $5, $6)
     returning id`,
    [
      buyerId,
      `BB-${randomUUID().slice(0, 8)}`,
      status,
      payment,
      paid ? `pay_${randomUUID()}` : null,
      paid ? new Date() : null,
    ],
  );
  return rows[0]!.id;
}

test('a deleted buyer’s orders keep the invoice but lose their name and phone', async () => {
  const { pg, signIn, deletion } = await setup();
  const buyer = await signIn(BUYER);
  const id = await placeOrder(pg, buyer.id, 'delivered', 'paid');

  await deletion.deleteAccount(buyer.token, { accessToken: BUYER });

  const { rows } = await pg.query(
    `select delivery_name, delivery_phone, delivery_address, total_paise, gst_paise from orders.orders where id = $1`,
    [id],
  );
  assert.deepEqual(rows[0], {
    delivery_name: 'Deleted account',
    delivery_phone: '',
    delivery_address: 'Dharwad',
    total_paise: 118000,
    gst_paise: 18000,
  });
});

test('an unpaid order blocks deletion until it is cancelled', async () => {
  const { pg, signIn, deletion } = await setup();
  const buyer = await signIn(BUYER);
  const id = await placeOrder(pg, buyer.id, 'placed', 'pending');

  await assert.rejects(deletion.deleteAccount(buyer.token, { accessToken: BUYER }), /still open/);

  await pg.query(`update orders.orders set status = 'cancelled' where id = $1`, [id]);
  await deletion.deleteAccount(buyer.token, { accessToken: BUYER });
  const { rows } = await pg.query<{ disabled_at: Date | null }>(
    'select disabled_at from identity.users where id = $1',
    [buyer.id],
  );
  assert.notEqual(rows[0]!.disabled_at, null);
});

test('an order placed after the first check still blocks, from inside the deletion', async () => {
  // The early check ran before the order existed; the deletion looks again
  // under the account's lock and finds it, so nothing is erased.
  const { pg, signIn, deletion } = await setup((modules) => ({
    countOpenOrders: (userId, sellerId, db) =>
      db ? modules.countOpenOrders(userId, sellerId, db) : Promise.resolve(0),
  }));
  const buyer = await signIn(BUYER);
  await placeOrder(pg, buyer.id, 'placed', 'unpaid');

  await assert.rejects(deletion.deleteAccount(buyer.token, { accessToken: BUYER }), /still open/);

  const { rows } = await pg.query<{ disabled_at: Date | null; delivery_name: string }>(
    `select disabled_at, delivery_name from identity.users, orders.orders
     where identity.users.id = $1 and orders.orders.user_id = $1`,
    [buyer.id],
  );
  assert.deepEqual(rows[0], { disabled_at: null, delivery_name: 'Asha' });
});

test('re-erasing after a restore is never blocked by orders', async () => {
  const { pg, signIn, deletion } = await setup();
  const buyer = await signIn(BUYER);
  await placeOrder(pg, buyer.id, 'placed', 'unpaid');

  assert.equal(await deletion.eraseRestored(buyer.id), true);
});

test('deleting an account erases a sealed PAN with the rest of the applications', async () => {
  const { pg, signIn, deletion } = await setup();
  const seller = await signIn(BUYER);
  // As a submission writes them now: sealed, with only the last four in the clear.
  await pg.query(
    `insert into identity.seller_applications (user_id, reference_number, pan_enc, pan_last4)
     values ($1, 'BNB-SELLER-9', 'v1:sealed', '234F')`,
    [seller.id],
  );
  await pg.query(
    `insert into identity.agent_applications (user_id, reference_number, agent_type, pan_enc, pan_last4)
     values ($1, 'BNB-AGENT-2026-000009', 'independent_agent', 'v1:sealed', '234F')`,
    [seller.id],
  );

  await deletion.deleteAccount(seller.token, { accessToken: BUYER });

  for (const table of ['seller_applications', 'agent_applications']) {
    const { rows } = await pg.query<{ pan_enc: string | null; pan_last4: string | null }>(
      `select pan_enc, pan_last4 from identity.${table} where user_id = $1`,
      [seller.id],
    );
    assert.deepEqual(rows[0], { pan_enc: null, pan_last4: null }, table);
  }
});

test('documents attached to the deleted person’s listings and drafts are removed, and nobody else’s', async () => {
  const { pg, signIn, deletion, post, removed } = await setup();
  const owner = await signIn(OWNER);
  const other = await signIn(BUYER);
  const published = await post(owner.id);
  const draft = await post(owner.id);
  const theirs = await post(other.id);
  await pg.query(`update estate.listings set status = 'draft' where listing_code = $1`, [draft.listingCode]);
  for (const [listing, key] of [
    [published, 'listings/deed-published.pdf'],
    [draft, 'listings/deed-draft.pdf'],
    [theirs, 'listings/deed-theirs.pdf'],
  ] as const) {
    await pg.query(
      `insert into estate.listing_documents (listing_id, kind, storage_key, file_name)
       select id, 'ownership_proof', $2, 'deed.pdf' from estate.listings where listing_code = $1`,
      [listing.listingCode, key],
    );
  }

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  assert.deepEqual([...removed].sort(), ['listings/deed-draft.pdf', 'listings/deed-published.pdf']);
  const left = await pg.query<{ storage_key: string }>('select storage_key from estate.listing_documents');
  assert.deepEqual(left.rows.map((row) => row.storage_key), ['listings/deed-theirs.pdf']);
});

test('photos, floor plans, video and voice-over leave every listing and draft of the deleted person, and nobody else’s', async () => {
  const { pg, db, signIn, deletion, post, removed } = await setup();
  const owner = await signIn(OWNER);
  const other = await signIn(BUYER);
  const published = await post(owner.id);
  const takenDown = await post(owner.id);
  const draft = await post(owner.id);
  const theirs = await post(other.id);
  await pg.query(`update estate.listings set status = 'draft' where listing_code = $1`, [draft.listingCode]);
  await pg.query(`update estate.listings set status = 'archived' where listing_code = $1`, [takenDown.listingCode]);
  await pg.query(`update estate.listings set video_url = 'https://www.youtube.com/watch?v=abcdefghijk'`);
  for (const [listing, kind, key, url] of [
    [published, 'photo', 'listings/front.jpg', '/v1/x'],
    [published, 'floor_plan', 'listings/plan.png', '/v1/x'],
    [published, 'video', 'listings/tour.mp4', '/v1/x'],
    [published, 'voice_over', 'listings/talk.mp3', '/v1/x'],
    [published, 'photo', null, 'https://example.com/elsewhere.jpg'],
    // Half sent: its bytes are kept too.
    [takenDown, 'video', 'listings/half.mp4', ''],
    [draft, 'photo', 'listings/draft.jpg', '/v1/x'],
    [theirs, 'photo', 'listings/theirs.jpg', '/v1/x'],
  ] as const) {
    await pg.query(
      `insert into estate.listing_media (listing_id, kind, url, storage_key)
       select id, $2, $3, $4 from estate.listings where listing_code = $1`,
      [listing.listingCode, kind, url, key],
    );
  }

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  assert.deepEqual(
    [...removed].sort(),
    ['draft.jpg', 'front.jpg', 'half.mp4', 'plan.png', 'talk.mp3', 'tour.mp4'].map((name) => `listings/${name}`),
  );
  const left = await pg.query<{ storage_key: string }>('select storage_key from estate.listing_media');
  assert.deepEqual(left.rows.map((row) => row.storage_key), ['listings/theirs.jpg']);
  const links = await pg.query<{ mine: boolean; linked: boolean }>(
    'select posted_by_user_id = $1 as mine, video_url is not null as linked from estate.listings',
    [owner.id],
  );
  assert.ok(links.rows.every((row) => row.linked !== row.mine));

  // An upload that was already on its way when the account went keeps nothing.
  const { rows } = await pg.query<{ id: string }>('select id from estate.listings where listing_code = $1', [
    published.listingCode,
  ]);
  const repository = new EstateRepository(db as never);
  const late = { id: randomUUID(), listingId: rows[0]!.id, kind: 'photo' as const, tag: null, url: '/v1/x' };
  const added = await repository.addPhoto(
    { ...late, storageKey: 'listings/late.jpg', contentType: 'image/jpeg', sizeBytes: 1 },
    20,
    owner.id,
  );
  assert.equal(added.added, false);
  const video = { storageKey: 'listings/late.mp4', contentType: 'video/mp4', sizeBytes: 1 };
  assert.equal((await repository.startVideo(late.listingId, video, 'video', owner.id)).id, null);
});

test('project images leave with the deleted person, and a late upload keeps nothing', async () => {
  const { pg, db, signIn, deletion, removed } = await setup();
  const owner = await signIn(OWNER);
  const other = await signIn(BUYER);
  const projectIds: string[] = [];
  for (const [n, userId, status] of [
    [1, owner.id, 'published'],
    [2, owner.id, 'draft'],
    [3, other.id, 'published'],
  ] as const) {
    projectIds.push(await insertProject(pg, n, userId, status));
    await pg.query(
      `insert into estate.project_media (project_id, kind, url, storage_key, content_type, size_bytes)
       values ($1, 'photo', '/v1/x', $2, 'image/jpeg', 1)`,
      [projectIds.at(-1), `projects/${n}.jpg`],
    );
  }

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  assert.deepEqual([...removed].sort(), ['projects/1.jpg', 'projects/2.jpg']);
  const left = await pg.query<{ storage_key: string }>('select storage_key from estate.project_media');
  assert.deepEqual(left.rows.map((row) => row.storage_key), ['projects/3.jpg']);
  const repository = new ProjectsRepository(db as never);
  const late = { kind: 'photo', storageKey: 'projects/late.jpg', contentType: 'image/jpeg', sizeBytes: 1 };
  for (const projectId of projectIds.slice(0, 2)) {
    assert.equal(await repository.addMedia({ projectId, ...late }, 20, (id) => id), null);
  }
  assert.ok(await repository.addMedia({ projectId: projectIds[2]!, ...late }, 20, (id) => id));
});

test('a deleted person’s business portfolio goes, with the images we stored', async () => {
  const { pg, signIn, deletion, removed } = await setup();
  const owner = await signIn(OWNER);
  const other = await signIn(BUYER);
  const file = `${randomUUID()}.jpg`;
  for (const userId of [owner.id, other.id]) {
    const id = randomUUID();
    const providerId = await insertProvider(pg, userId);
    await pg.query(
      `insert into trades.professional_portfolio (id, provider_id, title, description, category, year, city, image_url)
       values ($1, $2, 'Villa', 'A villa', 'home', 2025, 'Dharwad', $3), ($4, $2, 'Shop', 'A shop', 'shop', 2025, 'Dharwad', 'https://example.com/a.jpg')`,
      [id, providerId, `/v1/services/portfolio/${id}/image/${file}`, randomUUID()],
    );
  }

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  assert.deepEqual(removed, [`professional_portfolio/${file}`]);
  const left = await pg.query<{ owner: string }>(
    `select p.posted_by_user_id as owner from trades.professional_portfolio i join trades.providers p on p.id = i.provider_id`,
  );
  assert.deepEqual(left.rows.map((row) => row.owner), [other.id, other.id]);
});

test('a project sent back for changes with its RERA number cleared does not block the deletion', async () => {
  const { pg, signIn, deletion } = await setup();
  const owner = await signIn(OWNER);
  const id = await insertProject(pg, 1, owner.id, 'changes_required');
  await pg.query('update estate.projects set rera_number = null, rera_state = null where id = $1', [id]);

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  const { rows } = await pg.query<{ status: string }>('select status from estate.projects where id = $1', [id]);
  assert.equal(rows[0]!.status, 'changes_required', 'never public, so nothing to take down');
});

test('a deleted builder’s own page goes, unless it still has a live project', async () => {
  const { pg, db, signIn, deletion } = await setup();
  const owner = await signIn(OWNER);
  await insertProject(pg, 1, owner.id, 'published');
  const repository = new ProjectsRepository(db as never);
  assert.ok(await repository.findBuilderBySlug('builder-1'));

  // Suspended by staff, not deleted: the live project still links to the page.
  await pg.query('update identity.users set disabled_at = now() where id = $1', [owner.id]);
  assert.ok(await repository.findBuilderBySlug('builder-1'));
  await pg.query('update identity.users set disabled_at = null where id = $1', [owner.id]);

  await deletion.deleteAccount(owner.token, { accessToken: OWNER });

  assert.equal(await repository.findBuilderBySlug('builder-1'), null);
});
