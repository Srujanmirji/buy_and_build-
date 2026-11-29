import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { EstateRepository } from '../estate/listings/listings.repository.js';
import { SellerRepository } from '../seller/seller.repository.js';
import { SupportRepository } from '../support/support.repository.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';
import { listingReviewed, sellerApplicationReviewed, supportAnswered } from './review-messages.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * Admin decisions and the notifications they send, against the real
 * repositories, migrations and Postgres. The services' own tests use fakes,
 * which cannot see a transaction.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const one = async (sql: string, params: unknown[] = []) =>
    ((await pg.query<{ id: string }>(sql, params)).rows[0] as { id: string }).id;

  const applicant = await one(`insert into identity.users (phone) values ('+919800000011') returning id`);
  const admin = await one(`insert into identity.users (phone, role) values ('+919800000012', 'admin') returning id`);
  const application = await one(
    `insert into identity.seller_applications (user_id, reference_number, status, submitted_at, business_name)
     values ($1, 'BNB-SELLER-2026-123456', 'submitted', now(), 'Dharwad Traders') returning id`,
    [applicant],
  );

  return {
    pg,
    db,
    applicant,
    admin,
    application,
    one,
    notifications: new NotificationsService(new NotificationsRepository()),
  };
}

const inbox = async (pg: PGlite) =>
  (await pg.query<{ user_id: string; kind: string; body: string; link: string | null }>(
    'select user_id, kind, body, link from notifications.notifications',
  )).rows;

test('approving an applicant creates the seller and tells them, together', async () => {
  const { pg, db, applicant, admin, application, notifications } = await setup();

  await new SellerRepository(db as never).review(
    { id: application, status: 'approved', reviewerFeedback: null, reviewedBy: admin },
    async (tx, reviewed) => {
      await notifications.record(tx, sellerApplicationReviewed('approved', reviewed));
    },
  );

  const rows = await inbox(pg);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.user_id, applicant);
  assert.equal(rows[0]?.kind, 'seller_application_approved');
  const sellers = await pg.query('select 1 from identity.sellers');
  assert.equal(sellers.rows.length, 1);
});

test('if telling them fails, nobody is half-approved', async () => {
  // No seller created without the applicant hearing, and no "you can start
  // selling" for an approval that did not happen.
  const { pg, db, admin, application } = await setup();

  await assert.rejects(
    new SellerRepository(db as never).review(
      { id: application, status: 'approved', reviewerFeedback: null, reviewedBy: admin },
      async () => {
        throw new Error('notification step failed');
      },
    ),
  );

  const [app] = (await pg.query<{ status: string }>('select status from identity.seller_applications')).rows;
  assert.equal(app?.status, 'submitted');
  assert.equal((await pg.query('select 1 from identity.sellers')).rows.length, 0);
  assert.equal((await inbox(pg)).length, 0);
});

test('a support answer reaches an account holder; a signed-out ticket has no inbox', async () => {
  const { pg, db, applicant, admin, one, notifications } = await setup();
  const withAccount = await one(
    `insert into support.tickets (ticket_code, user_id, name, email, category, message)
     values ('TKT-1', $1, 'Anand', 'anand@example.com', 'order', 'Where is my cement order please?') returning id`,
    [applicant],
  );
  const anonymous = await one(
    `insert into support.tickets (ticket_code, name, email, category, message)
     values ('TKT-2', 'Visitor', 'visitor@example.com', 'other', 'Do you deliver to Dharwad at all?') returning id`,
  );
  const hook = async (tx: never, responded: { userId: string | null; ticketCode: string; status: string }) => {
    if (responded.status !== 'answered' || responded.userId === null) return;
    await notifications.record(tx, supportAnswered({ userId: responded.userId, ticketCode: responded.ticketCode }));
  };
  const repository = new SupportRepository(db as never);

  const answered = await repository.respond(
    { id: withAccount, status: 'answered', responseNote: 'Called him on 9845012345, ETA tomorrow.', respondedBy: admin },
    hook as never,
  );
  await repository.respond(
    { id: anonymous, status: 'answered', responseNote: 'Emailed the delivery map.', respondedBy: admin },
    hook as never,
  );

  const rows = await inbox(pg);
  assert.equal(rows.length, 1, 'only the account holder has an inbox');
  assert.equal(rows[0]?.body, 'Request TKT-1 has been answered.');
  assert.doesNotMatch(rows[0]?.body ?? '', /9845012345|ETA/, 'the admin note is not quoted');
  assert.equal('userId' in (answered ?? {}), false, 'the admin response keeps its old shape');
});

test('a reviewed listing tells its poster, linking to where they can see it', async () => {
  const { pg, db, applicant, admin, one, notifications } = await setup();
  const listing = await one(
    `insert into estate.listings
       (listing_code, posted_by_user_id, purpose, status, title, locality_public, city, state,
        property_type, relationship, sale_price_paise)
     values ('PROP-2026-000001', $1, 'sale', 'pending_review', '3 BHK near Gokul Road', 'Gokul Road',
             'Hubballi', 'Karnataka', 'apartment', 'owner', 750000000) returning id`,
    [applicant],
  );

  await new EstateRepository(db as never).setModerationResult(
    listing,
    'rejected',
    admin,
    'The photos show a different property.',
    async (tx, reviewed) => {
      await notifications.record(tx, listingReviewed('rejected', reviewed));
    },
  );

  const rows = await inbox(pg);
  assert.equal(rows[0]?.user_id, applicant);
  assert.equal(rows[0]?.kind, 'listing_rejected');
  assert.equal(rows[0]?.body, 'The photos show a different property.');
  assert.equal(rows[0]?.link, '/sell/listed');
});
