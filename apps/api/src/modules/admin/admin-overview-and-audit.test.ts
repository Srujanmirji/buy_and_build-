import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { pino } from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { PayoutsRepository } from '../payouts/payouts.repository.js';
import { AdminRepository } from './admin.repository.js';
import { AuditRepository } from './audit.repository.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function createDb() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  await pg.query(
    `insert into geo.pincodes(pincode, district, state) values ('560001', 'Bengaluru Urban', 'Karnataka')
     on conflict do nothing`,
  );
  return { pg, db };
}

test('getOverview counts seller + agent KYC, net revenue after refunds, and live queues', async () => {
  const { pg, db } = await createDb();

  const [buyerId, sellerUserId, sellerUser2Id, adminId] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone, full_name, role) values
        ('+919800010001', 'Buyer One', 'buyer'),
        ('+919800010002', 'Seller Pending', 'buyer'),
        ('+919800010004', 'Seller Approved', 'buyer'),
        ('+919800010003', 'Head Admin', 'admin')
       returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string, string];

  // 1 pending seller KYC + 1 draft (excluded) + 1 approved (excluded, used for sellers FK)
  await pg.query(
    `insert into identity.seller_applications(user_id, reference_number, business_name, status, submitted_at) values
      ($1, 'SLR-0001', 'Pending Cement', 'submitted', now()),
      ($2, 'SLR-0002', 'Draft Co', 'draft', null)`,
    [sellerUserId, buyerId],
  );
  const approvedSellerAppId = (
    await pg.query<{ id: string }>(
      `insert into identity.seller_applications(user_id, reference_number, business_name, status, submitted_at)
       values ($1, 'SLR-0003', 'Apex Cement', 'approved', now()) returning id`,
      [sellerUser2Id],
    )
  ).rows[0]!.id;

  // 1 pending agent KYC
  await pg.query(
    `insert into identity.agent_applications(user_id, reference_number, agent_type, primary_city, status, submitted_at) values
      ($1, 'AGT-0001', 'independent_agent', 'Bengaluru', 'submitted', now())`,
    [buyerId],
  );

  // Active seller missing commission rate
  const sellerId = (
    await pg.query<{ id: string }>(
      `insert into identity.sellers(user_id, application_id, business_name, status, commission_bp)
       values ($1, $2, 'Apex Cement', 'active', null) returning id`,
      [sellerUser2Id, approvedSellerAppId],
    )
  ).rows[0]!.id;

  // Paid order (₹1,000) with succeeded partial refund (₹250) -> net ₹750
  const orderId = (
    await pg.query<{ id: string }>(
      `insert into orders.orders(
        order_code, user_id, seller_id, status, payment_status,
        delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
        subtotal_paise, gst_paise, delivery_paise, total_paise, gateway_payment_id, paid_at
       ) values (
        'ORD-OV-001', $1, $2, 'confirmed', 'paid',
        'Buyer One', '9800010001', '560001', '12 MG Road', 'morning',
        84746, 15254, 0, 100000, 'cf_pay_ov_1', now()
       ) returning id`,
      [buyerId, sellerId],
    )
  ).rows[0]!.id;

  await pg.query(
    `insert into orders.refunds(
      order_id, refund_id, amount_paise, status, reason, requested_by, settled_at
     ) values ($1, 'ref-ov-1', 25000, 'succeeded', 'Damaged bags', $2, now())`,
    [orderId, adminId],
  );

  // Support tickets: 1 urgent open, 1 standard open, 1 closed
  await pg.query(
    `insert into support.tickets(ticket_code, user_id, name, email, category, priority, status, message) values
      ('TKT-1', $1, 'Buyer One', 'buyer@example.com', 'order', 'urgent', 'open', 'Urgent order help needed right away'),
      ('TKT-2', $1, 'Buyer One', 'buyer@example.com', 'general', 'standard', 'open', 'Standard question about materials'),
      ('TKT-3', $1, 'Buyer One', 'buyer@example.com', 'general', 'standard', 'closed', 'Already solved support issue')`,
    [buyerId],
  );

  // Open unapplied payment
  await pg.query(
    `insert into orders.unapplied_payments(gateway_order_id, gateway_payment_id, amount_paise, status, reason)
     values ('cf_ord_u1', 'cf_pay_unapplied_1', 50000, 'open', 'order_cancelled')`,
  );

  // Pending referral withdrawal
  await pg.query(
    `insert into referral.agents(code, user_id, agent_name, is_approved)
     values ('REF001', $1, 'Agent One', true)`,
    [buyerId],
  );
  await pg.query(
    `insert into referral.withdrawals(agent_code, points, status)
     values ('REF001', 1000, 'requested')`,
  );

  // Pending project
  const builderId = (
    await pg.query<{ id: string }>(
      `insert into estate.builders(slug, name, managed_by_user_id)
       values ('skyline-builders', 'Skyline Builders', $1) returning id`,
      [buyerId],
    )
  ).rows[0]!.id;
  await pg.query(
    `insert into estate.projects(
      project_code, builder_id, posted_by_user_id, status, construction_status, name, locality_public, city, state
     ) values (
      'PRJ-0001', $1, $2, 'pending_review', 'ready', 'Skyline Villas', 'Whitefield', 'Bengaluru', 'Karnataka'
     )`,
    [builderId, buyerId],
  );

  const repo = new AdminRepository(db as never);
  const overview = await repo.getOverview();

  assert.equal(overview.pendingSellerKycCount, 1);
  assert.equal(overview.pendingAgentKycCount, 1);
  assert.equal(overview.pendingKycCount, 2);
  assert.equal(overview.revenuePaise, 100000);
  assert.equal(overview.refundedPaise, 25000);
  assert.equal(overview.netRevenuePaise, 75000);
  assert.equal(overview.openSupportCount, 2);
  assert.equal(overview.urgentSupportCount, 1);
  assert.equal(overview.openUnappliedPaymentsCount, 1);
  assert.equal(overview.pendingWithdrawalsCount, 1);
  assert.equal(overview.pendingProjectsCount, 1);
  assert.equal(overview.sellersMissingCommissionCount, 1);
});

test('payoutHistory returns recorded seller payout batches with UTR reference and order codes', async () => {
  const { pg, db } = await createDb();

  const [buyerId, sellerUserId, financeId] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone, full_name, role) values
        ('+919800020001', 'Buyer Two', 'buyer'),
        ('+919800020002', 'Seller Two', 'buyer'),
        ('+919800020003', 'Priya Finance', 'admin')
       returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string];

  const sellerAppId = (
    await pg.query<{ id: string }>(
      `insert into identity.seller_applications(user_id, reference_number, business_name, status, submitted_at)
       values ($1, 'SLR-PAY-1', 'Steel Mart', 'approved', now()) returning id`,
      [sellerUserId],
    )
  ).rows[0]!.id;

  const sellerId = (
    await pg.query<{ id: string }>(
      `insert into identity.sellers(user_id, application_id, business_name, status, commission_bp)
       values ($1, $2, 'Steel Mart', 'active', 1000) returning id`,
      [sellerUserId, sellerAppId],
    )
  ).rows[0]!.id;

  const orderId = (
    await pg.query<{ id: string }>(
      `insert into orders.orders(
        order_code, user_id, seller_id, status, payment_status,
        delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
        subtotal_paise, gst_paise, delivery_paise, total_paise, gateway_payment_id, paid_at, delivered_at
       ) values (
        'ORD-PAY-001', $1, $2, 'delivered', 'paid',
        'Buyer Two', '9800020001', '560001', '99 Ring Road', 'afternoon',
        100000, 18000, 0, 118000, 'cf_pay_p1', now() - interval '10 days', now() - interval '9 days'
       ) returning id`,
      [buyerId, sellerId],
    )
  ).rows[0]!.id;

  const batchId = '11111111-1111-4111-8111-111111111111';
  await pg.query(
    `insert into payouts.ledger_entries(
      seller_id, order_id, entry_type, amount_paise, payout_batch_id, note, created_by
     ) values (
      $1, $2, 'payout', -106200, $3, 'Bank transfer reference UTR99887766, payout 11111111', $4
     )`,
    [sellerId, orderId, batchId, financeId],
  );

  const payoutsRepo = new PayoutsRepository(db as never);
  const history = await payoutsRepo.payoutHistory({ page: 1, limit: 10 });

  assert.equal(history.total, 1);
  assert.equal(history.items[0]!.payoutId, batchId);
  assert.equal(history.items[0]!.sellerName, 'Steel Mart');
  assert.equal(history.items[0]!.amountPaise, 106200);
  assert.equal(history.items[0]!.reference, 'UTR99887766');
  assert.deepEqual(history.items[0]!.paidOrderCodes, ['ORD-PAY-001']);
  assert.equal(history.items[0]!.recordedByName, 'Priya Finance');
});

test('AuditRepository.list filters by action prefix, actor name/phone, and date window', async () => {
  const { pg, db } = await createDb();

  const [yuvarajId, priyaId] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone, full_name, role) values
        ('+919800030001', 'Yuvaraj Koti', 'admin'),
        ('+919800030002', 'Priya Rao', 'admin')
       returning id`,
    )
  ).rows.map((r) => r.id) as [string, string];

  await pg.query(
    `insert into audit.entries(actor_user_id, action, subject_type, subject_id, detail, created_at) values
      ($1, 'seller.commission_updated', 'seller', 's-1', '{}', '2026-04-02T10:00:00Z'),
      ($2, 'payout.recorded', 'seller', 's-1', '{}', '2026-04-05T10:00:00Z'),
      ($1, 'user.blocked', 'user', 'u-1', '{}', '2026-04-10T10:00:00Z')`,
    [yuvarajId, priyaId],
  );

  const auditRepo = new AuditRepository(db as never, pino({ enabled: false }));

  const byAction = await auditRepo.list({ action: 'seller.' });
  assert.equal(byAction.length, 1);
  assert.equal(byAction[0]!.action, 'seller.commission_updated');

  const byActor = await auditRepo.list({ actor: 'Priya' });
  assert.equal(byActor.length, 1);
  assert.equal(byActor[0]!.action, 'payout.recorded');

  const byDates = await auditRepo.list({
    from: new Date('2026-04-04T00:00:00Z'),
    to: new Date('2026-04-06T00:00:00Z'),
  });
  assert.equal(byDates.length, 1);
  assert.equal(byDates[0]!.action, 'payout.recorded');
});
