import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { pino } from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { ForbiddenError } from '../../platform/http/app-error.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { createAdminRouter } from './admin.routes.js';
import { RevenueSheetsRepository } from './revenue-sheets.repository.js';
import { renderOrderGstRegisterCsv, renderSummaryCsv } from './revenue-sheets.csv.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function seedFixture() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  await pg.query(
    `insert into geo.pincodes(pincode, district, state) values ('560001', 'Bengaluru Urban', 'Karnataka')
     on conflict do nothing`,
  );

  const [buyerId, sellerUserId, adminId] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone, full_name, role) values
        ('+919811100001', 'Buyer Alpha', 'buyer'),
        ('+919811100002', 'Seller Alpha', 'buyer'),
        ('+919811100003', 'Finance Admin', 'admin')
       returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string];

  const sellerAppId = (
    await pg.query<{ id: string }>(
      `insert into identity.seller_applications(user_id, reference_number, business_name, gstin, status, submitted_at)
       values ($1, 'SLR-REV-1', '=SUM(A1:A2) Traders', '29ABCDE1234F1Z5', 'approved', now()) returning id`,
      [sellerUserId],
    )
  ).rows[0]!.id;

  const sellerId = (
    await pg.query<{ id: string }>(
      `insert into identity.sellers(user_id, application_id, business_name, gstin, status, commission_bp)
       values ($1, $2, '=SUM(A1:A2) Traders', '29ABCDE1234F1Z5', 'active', 250) returning id`,
      [sellerUserId, sellerAppId],
    )
  ).rows[0]!.id;

  // Minimal catalogue items for order_items FKs (28% cement + 18% steel)
  await pg.query(
    `insert into catalogue.categories(slug, name) values ('rev_cement', 'Cement') on conflict do nothing`,
  );
  await pg.query(
    `insert into catalogue.brands(slug, name) values ('rev_brand', 'Rev Brand') on conflict do nothing`,
  );
  const [sku28Id, sku18Id] = (
    await pg.query<{ id: string }>(
      `insert into catalogue.skus(sku_code, name, category, brand, unit, gst_rate_bp) values
        ('CEM-53-REV', 'OPC 53 Cement', 'rev_cement', 'rev_brand', 'bag', 2800),
        ('STL-12-REV', 'TMT 12mm Bar', 'rev_cement', 'rev_brand', 'piece', 1800)
       returning id`,
    )
  ).rows.map((r) => r.id) as [string, string];
  const [offer28Id, offer18Id] = (
    await pg.query<{ id: string }>(
      `insert into catalogue.offers(sku_id, seller_id, price_paise, stock_qty) values
        ($1, $3, 50000, 100),
        ($2, null, 100000, 100)
       returning id`,
      [sku28Id, sku18Id, sellerId],
    )
  ).rows.map((r) => r.id) as [string, string];

  // 1) IST Midnight Boundary order: paid 2026-03-31T20:00:00Z = 2026-04-01 01:30 IST (FY 2026-27!)
  const istOrderId = (
    await pg.query<{ id: string }>(
      `insert into orders.orders(
        order_code, user_id, seller_id, status, payment_status,
        delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
        subtotal_paise, gst_paise, delivery_paise, total_paise, gateway_payment_id, paid_at
       ) values (
        'ORD-IST-001', $1, null, 'confirmed', 'paid',
        'Buyer Alpha', '9811100001', '560001', '12 MG Road', 'morning',
        100000, 18000, 0, 118000, 'cf_pay_ist_1', '2026-03-31T20:00:00Z'
       ) returning id`,
      [buyerId],
    )
  ).rows[0]!.id;
  await pg.query(
    `insert into orders.order_items(
      order_id, sku_id, offer_id, seller_id, sku_code, name, unit,
      unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise, commission_bp, commission_paise
     ) values ($1, $2, $3, null, 'STL-12', 'TMT 12mm Bar', 'piece', 100000, 1800, 1, 100000, 18000, 0, 0)`,
    [istOrderId, sku18Id, offer18Id],
  );

  // 2) Third-party order paid 2026-04-10 10:00 IST (04:30Z): subtotal ₹10,000, GST 28% ₹2,800, delivery ₹250, total ₹13,050
  const order3pId = (
    await pg.query<{ id: string }>(
      `insert into orders.orders(
        order_code, user_id, seller_id, status, payment_status,
        delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
        subtotal_paise, gst_paise, delivery_paise, total_paise, gateway_payment_id, paid_at
       ) values (
        'ORD-3P-001', $1, $2, 'delivered', 'paid',
        'Buyer Alpha', '9811100001', '560001', '12 MG Road', 'morning',
        1000000, 280000, 25000, 1305000, 'cf_pay_3p_1', '2026-04-10T04:30:00Z'
       ) returning id`,
      [buyerId, sellerId],
    )
  ).rows[0]!.id;
  await pg.query(
    `insert into orders.order_items(
      order_id, sku_id, offer_id, seller_id, sku_code, name, unit,
      unit_price_paise, gst_rate_bp, quantity, line_subtotal_paise, line_gst_paise, commission_bp, commission_paise
     ) values ($1, $2, $3, $4, 'CEM-53', 'OPC 53 Cement', 'bag', 50000, 2800, 20, 1000000, 280000, 250, 25000)`,
    [order3pId, sku28Id, offer28Id, sellerId],
  );
  await pg.query(
    `insert into payouts.ledger_entries(
      seller_id, order_id, entry_type, amount_paise, gross_paise, commission_paise, note, created_at
     ) values ($1, $2, 'sale', 1280000, 1305000, 25000, 'Order ORD-3P-001 paid', '2026-04-10T04:30:00Z')`,
    [sellerId, order3pId],
  );

  // 3) Partial refund settled 2 days later on 2026-04-12 15:00 IST (09:30Z): ₹2,610 (261,000 paise), commission returned ₹50 (5,000 paise)
  const refundId = (
    await pg.query<{ id: string }>(
      `insert into orders.refunds(
        order_id, refund_id, amount_paise, reason, status, requested_by, created_at, settled_at
       ) values (
        $1, 'ref-3p-1', 261000, 'Damaged 4 bags', 'succeeded', $2, '2026-04-12T09:00:00Z', '2026-04-12T09:30:00Z'
       ) returning id`,
      [order3pId, adminId],
    )
  ).rows[0]!.id;
  await pg.query(
    `insert into payouts.ledger_entries(
      seller_id, order_id, refund_id, entry_type, amount_paise, gross_paise, commission_paise, note, created_at
     ) values ($1, $2, $3, 'refund', -256000, 261000, 5000, 'Refund ref-3p-1', '2026-04-12T09:30:00Z')`,
    [sellerId, order3pId, refundId],
  );

  // 4) Seller payout sent on 2026-04-18 12:00 IST (06:30Z): ₹10,240 (1,024,000 paise)
  await pg.query(
    `insert into payouts.ledger_entries(
      seller_id, order_id, entry_type, amount_paise, payout_batch_id, note, created_by, created_at
     ) values (
      $1, $2, 'payout', -1024000, '22222222-2222-4222-8222-222222222222',
      'Bank transfer reference UTR123456, payout 22222222', $3, '2026-04-18T06:30:00Z'
     )`,
    [sellerId, order3pId, adminId],
  );

  // 5) Referral earn (400 pts = ₹400 = 40,000 paise) on 2026-04-10 + paid withdrawal on 2026-04-19
  await pg.query(
    `insert into referral.agents(code, user_id, agent_name, is_approved)
     values ('REVAG1', $1, 'Referral Agent', true)`,
    [buyerId],
  );
  await pg.query(
    `insert into referral.ledger_entries(agent_code, entry_type, points, listing_id, listing_kind, referred_user_id, note, created_at)
     values ('REVAG1', 'earn', 400, '33333333-3333-4333-8333-333333333333', 'property', $1, 'Approved listing bonus', '2026-04-10T05:00:00Z')`,
    [sellerUserId],
  );
  await pg.query(
    `insert into referral.withdrawals(agent_code, points, status, transfer_reference, requested_at, settled_at, settled_by)
     values ('REVAG1', 400, 'paid', 'UTRREF99', '2026-04-18T10:00:00Z', '2026-04-19T06:00:00Z', $1)`,
    [adminId],
  );

  // 6) Open unapplied payment ₹500 (50,000 paise)
  await pg.query(
    `insert into orders.unapplied_payments(gateway_order_id, gateway_payment_id, amount_paise, status, reason)
     values ('cf_ord_rev_u', 'cf_pay_rev_u', 50000, 'open', 'order_cancelled')`,
  );

  return { pg, db, adminId };
}

test('IST midnight boundary buckets 2026-03-31T20:00:00Z into 2026-04-01 and FY 2026-27', async () => {
  const { db } = await seedFixture();
  const repo = new RevenueSheetsRepository(db as never);

  const daily = await repo.getSheet({
    granularity: 'daily',
    fiscalMode: 'indian_fy',
    from: '2026-03-31',
    to: '2026-04-01',
  });
  assert.equal(daily.rows.find((r) => r.periodKey === '2026-03-31'), undefined);
  const apr1 = daily.rows.find((r) => r.periodKey === '2026-04-01');
  assert.ok(apr1, '2026-04-01 row must exist');
  assert.equal(apr1.paidOrders, 1);
  assert.equal(apr1.grossCollectedPaise, 118000);
  assert.equal(apr1.firstPartyGrossPaise, 118000);
  assert.equal(apr1.firstPartySubtotalPaise, 100000);

  const yearlyFy = await repo.getSheet({
    granularity: 'yearly',
    fiscalMode: 'indian_fy',
    from: '2025-04-01',
    to: '2027-03-31',
  });
  assert.equal(yearlyFy.rows.find((r) => r.periodKey === 'FY2025-26'), undefined);
  const fy2627 = yearlyFy.rows.find((r) => r.periodKey === 'FY2026-27');
  assert.ok(fy2627, 'FY2026-27 row must exist');
  assert.equal(fy2627.paidOrders, 2);
});

test('reconciles 3P, 1P, later-day partial refund, payouts, referrals, unapplied, and GST slabs across granularities', async () => {
  const { db } = await seedFixture();
  const repo = new RevenueSheetsRepository(db as never);

  const daily = await repo.getSheet({
    granularity: 'daily',
    fiscalMode: 'indian_fy',
    from: '2026-04-01',
    to: '2026-04-30',
  });

  // Refund day (Apr 12) has negative netCollectedPaise and negative netCommissionPaise
  const apr10 = daily.rows.find((r) => r.periodKey === '2026-04-10')!;
  const apr12 = daily.rows.find((r) => r.periodKey === '2026-04-12')!;
  assert.equal(apr10.grossCollectedPaise, 1305000);
  assert.equal(apr10.grossCommissionPaise, 25000);
  assert.equal(apr10.sellerShareNetPaise, 1280000);
  assert.equal(apr10.referralEarnedPaise, 40000);

  assert.equal(apr12.grossCollectedPaise, 0);
  assert.equal(apr12.refundedPaise, 261000);
  assert.equal(apr12.netCollectedPaise, -261000);
  assert.equal(apr12.refundedCommissionPaise, 5000);
  assert.equal(apr12.netCommissionPaise, -5000);
  assert.equal(apr12.sellerShareNetPaise, -256000);

  // Totals across April 2026
  assert.equal(daily.unappliedHeldPaise, 50000);
  assert.equal(daily.totals.paidOrders, 2);
  assert.equal(daily.totals.refundCount, 1);
  assert.equal(daily.totals.subtotalPaise, 1100000);
  assert.equal(daily.totals.gstCollectedPaise, 298000);
  // Platform delivery only: the ₹250 on the 3P order is the seller's.
  assert.equal(daily.totals.deliveryCollectedPaise, 0);
  assert.equal(daily.totals.grossCollectedPaise, 1423000);
  assert.equal(daily.totals.refundedPaise, 261000);
  assert.equal(daily.totals.netCollectedPaise, 1162000);
  assert.equal(daily.totals.firstPartyGrossPaise, 118000);
  assert.equal(daily.totals.firstPartySubtotalPaise, 100000);
  assert.equal(daily.totals.sellerShareNetPaise, 1024000);
  assert.equal(daily.totals.grossCommissionPaise, 25000);
  assert.equal(daily.totals.refundedCommissionPaise, 5000);
  assert.equal(daily.totals.netCommissionPaise, 20000);
  assert.equal(daily.totals.firstPartyRefundedExGstPaise, 0);
  // netPlatformRevenue = netCommission (20,000) + 1P subtotal (100,000) + 1P delivery (0) - 1P refunds (0)
  assert.equal(daily.totals.netPlatformRevenuePaise, 120000);
  assert.equal(daily.totals.sellerPayoutsSentPaise, 1024000);
  assert.equal(daily.totals.referralEarnedPaise, 40000);
  assert.equal(daily.totals.referralPaidOutPaise, 40000);

  // GST slabs
  assert.deepEqual(daily.gstSlabs, [
    { gstRateBp: 1800, taxablePaise: 100000, gstPaise: 18000 },
    { gstRateBp: 2800, taxablePaise: 1000000, gstPaise: 280000 },
  ]);

  // Weekly & Monthly must produce identical grand totals
  for (const granularity of ['weekly', 'monthly', 'yearly'] as const) {
    const sheet = await repo.getSheet({
      granularity,
      fiscalMode: 'calendar',
      from: '2026-04-01',
      to: '2026-04-30',
    });
    assert.deepEqual(sheet.totals, daily.totals, `${granularity} totals must match daily totals`);
  }
});

test('CSV exports include UTF-8 BOM, neutralize formula injection, and routes enforce finance/head_admin RBAC', async (t) => {
  const { db, adminId } = await seedFixture();
  const repo = new RevenueSheetsRepository(db as never);

  const sheet = await repo.getSheet({
    granularity: 'monthly',
    fiscalMode: 'indian_fy',
    from: '2026-04-01',
    to: '2026-04-30',
  });
  const summaryCsv = renderSummaryCsv(sheet);
  assert.ok(summaryCsv.startsWith('\uFEFF'), 'summary CSV must start with UTF-8 BOM');
  assert.ok(summaryCsv.includes('14230.00'), 'summary CSV formats paise as rupees');

  const ordersRegister = await repo.getOrderGstRegister({ from: '2026-04-01', to: '2026-04-30' });
  const registerCsv = renderOrderGstRegisterCsv(ordersRegister);
  assert.ok(registerCsv.startsWith('\uFEFF'), 'register CSV must start with UTF-8 BOM');
  assert.ok(
    registerCsv.includes("'=SUM(A1:A2) Traders"),
    'formula injection leading = must be neutralized',
  );
  assert.ok(registerCsv.includes('29ABCDE1234F1Z5'));

  // Route RBAC + audit check
  const audited: string[] = [];
  const identity = {
    async requireAdmin() {
      throw new ForbiddenError('ADMIN_REQUIRED', 'Admin only');
    },
    async requireAnyStaff(token: string | undefined) {
      if (!token) throw new ForbiddenError('STAFF_REQUIRED', 'Staff only');
      return { id: adminId, role: 'admin', staffRoles: [token] };
    },
    async requireStaffRole(token: string | undefined, allowed: readonly string[]) {
      if (token === 'head_admin' || (token && allowed.includes(token))) {
        return { id: adminId, role: 'admin', staffRoles: [token] };
      }
      throw new ForbiddenError('STAFF_ROLE_REQUIRED', 'Not allowed');
    },
  };

  const none = {} as never;
  const app = express();
  app.use(
    createAdminRouter(
      none,
      identity as never,
      {
        list: async () => [],
        record: async (e: { action: string }) => {
          audited.push(e.action);
        },
      } as never,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      repo,
    ),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  // Moderator, verifier, catalogue_ops, support -> 403
  for (const role of ['moderator', 'verifier', 'catalogue_ops', 'support']) {
    const res = await fetch(
      `http://127.0.0.1:${port}/revenue-sheets?granularity=monthly&from=2026-04-01&to=2026-04-30`,
      { headers: { authorization: `Bearer ${role}` } },
    );
    assert.equal(res.status, 403, `${role} must be refused revenue-sheets`);
  }

  // Finance -> 200 JSON + 200 CSV + audited
  const jsonRes = await fetch(
    `http://127.0.0.1:${port}/revenue-sheets?granularity=monthly&fiscalMode=indian_fy&from=2026-04-01&to=2026-04-30`,
    { headers: { authorization: 'Bearer finance' } },
  );
  assert.equal(jsonRes.status, 200);
  const body = (await jsonRes.json()) as { totals: { grossCollectedPaise: number } };
  assert.equal(body.totals.grossCollectedPaise, 1423000);

  const csvRes = await fetch(
    `http://127.0.0.1:${port}/revenue-sheets/export.csv?kind=orders&from=2026-04-01&to=2026-04-30`,
    { headers: { authorization: 'Bearer head_admin' } },
  );
  assert.equal(csvRes.status, 200);
  assert.equal(csvRes.headers.get('cache-control'), 'private, no-store');
  assert.ok((csvRes.headers.get('content-type') ?? '').includes('text/csv'));
  assert.ok(audited.includes('revenue_sheet.exported'));
});

test('1P refunds take their ex-GST part off platform revenue on the settled IST day and add up exactly', async () => {
  const { pg, db, adminId } = await seedFixture();
  const orderId = (
    await pg.query<{ id: string }>(
      `insert into orders.orders(
        order_code, user_id, seller_id, status, payment_status,
        delivery_name, delivery_phone, delivery_pincode, delivery_address, delivery_slot,
        subtotal_paise, gst_paise, delivery_paise, total_paise, gateway_payment_id, paid_at
       ) select
        'ORD-1P-REF', id, null, 'delivered', 'refunded',
        'Test Buyer', '9999900001', '560001', '1 Test Road', 'morning',
        100001, 18000, 5000, 123001, 'cf_pay_1p_ref', '2026-04-15T04:30:00Z'
       from identity.users where phone = '+919811100001' returning id`,
    )
  ).rows[0]!.id;
  await pg.query(
    `insert into orders.refunds(order_id, refund_id, amount_paise, reason, status, requested_by, settled_at) values
      ($1, 'ref-1p-1', 41000, 'Part one', 'succeeded', $2, '2026-04-20T19:00:00Z'),
      ($1, 'ref-1p-2', 41000, 'Part two', 'succeeded', $2, '2026-04-25T06:00:00Z'),
      ($1, 'ref-1p-3', 41001, 'Part three', 'succeeded', $2, '2026-05-02T06:00:00Z')`,
    [orderId, adminId],
  );
  const repo = new RevenueSheetsRepository(db as never);
  const daily = (from: string, to: string) =>
    repo.getSheet({ granularity: 'daily', fiscalMode: 'indian_fy', from, to });
  const exGst = (refunded: number) => Math.floor((refunded * 105001) / 123001);

  const april = await daily('2026-04-01', '2026-04-30');
  assert.equal(april.rows.find((r) => r.periodKey === '2026-04-15')!.deliveryCollectedPaise, 5000);
  // 19:00Z on the 20th is 00:30 IST on the 21st.
  assert.equal(april.rows.find((r) => r.periodKey === '2026-04-20'), undefined);
  const apr21 = april.rows.find((r) => r.periodKey === '2026-04-21')!;
  assert.equal(apr21.firstPartyRefundedExGstPaise, exGst(41000));
  assert.equal(apr21.netPlatformRevenuePaise, -exGst(41000));

  // Earlier refunds count toward the running total even when they settled before the range.
  const may = await daily('2026-05-01', '2026-05-31');
  assert.equal(may.totals.firstPartyRefundedExGstPaise, 105001 - exGst(82000));

  const both = await daily('2026-04-01', '2026-05-31');
  assert.equal(both.totals.firstPartyRefundedExGstPaise, 105001);
  assert.equal(both.totals.netPlatformRevenuePaise, 120000);
  assert.match(renderSummaryCsv(both), /1P Refunds Ex-GST \(INR\)/);
});

test('buckets cut short by the requested range are clamped to it and labelled partial', async () => {
  const { db } = await seedFixture();
  const repo = new RevenueSheetsRepository(db as never);
  const sheet = (granularity: 'weekly' | 'monthly', from: string, to: string) =>
    repo.getSheet({ granularity, fiscalMode: 'indian_fy', from, to });

  const full = (await sheet('monthly', '2026-04-01', '2026-04-30')).rows[0]!;
  assert.equal(full.periodLabel, 'Apr 2026');

  const late = (await sheet('monthly', '2026-04-05', '2026-04-30')).rows[0]!;
  assert.deepEqual(
    [late.periodKey, late.periodLabel, late.startDate, late.endDate],
    ['2026-04', 'Apr 2026 (partial)', '2026-04-05', '2026-04-30'],
  );

  const week = (await sheet('weekly', '2026-04-10', '2026-04-11')).rows[0]!;
  assert.deepEqual(
    [week.periodKey, week.periodLabel, week.startDate, week.endDate],
    ['2026-04-06', '10 Apr 2026 – 11 Apr 2026 (partial)', '2026-04-10', '2026-04-11'],
  );
});

test('CSV formula guard looks past leading whitespace and newlines', () => {
  for (const sellerName of [' =1+1', '\n=1+1', '\nplain', '  @cmd']) {
    const csv = renderOrderGstRegisterCsv([{ sellerName } as never].map((r: object) => ({
      orderCode: 'O', paidDateIst: '', sellerGstin: '', deliveryPincode: '', gatewayPaymentId: '', payoutStatus: '',
      subtotalPaise: 0, gst0Paise: 0, gst5Paise: 0, gst12Paise: 0, gst18Paise: 0, gst28Paise: 0, gstOtherPaise: 0,
      totalGstPaise: 0, deliveryPaise: 0, totalPaise: 0, refundedPaise: 0, commissionPaise: 0, netSellerPayablePaise: 0,
      ...r,
    })) as never);
    assert.ok(csv.includes(`'${sellerName}`), JSON.stringify(sellerName));
  }
});

test('revenue routes reject impossible dates and over-long ranges', async (t) => {
  const identity = {
    async requireAnyStaff() {
      return { id: 'u', role: 'admin', staffRoles: ['finance'] };
    },
    async requireStaffRole() {
      return { id: 'u', role: 'admin', staffRoles: ['finance'] };
    },
  };
  const repo = {
    getSheet: async () => ({ rows: [], totals: {}, from: '', to: '' }),
    getOrderGstRegister: async () => [],
  };
  const none = {} as never;
  const app = express();
  app.use(
    createAdminRouter(
      none, identity as never, { record: async () => {} } as never,
      none, none, none, none, none, none, none, none, repo as never,
    ),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const status = async (path: string) =>
    (await fetch(`http://127.0.0.1:${port}/revenue-sheets${path}`, { headers: { authorization: 'Bearer x' } })).status;

  assert.equal(await status('?from=2026-02-30&to=2026-03-31'), 400);
  assert.equal(await status('?from=2026-01-01&to=2026-13-01'), 400);
  assert.equal(await status('?from=2028-02-29&to=2028-03-31'), 200);
  // 1,096 days inclusive is the most a summary covers.
  assert.equal(await status('?from=2024-01-01&to=2026-12-31'), 200);
  assert.equal(await status('?from=2024-01-01&to=2027-01-01'), 400);
  assert.equal(await status('?granularity=yearly'), 200);
  // 366 for the order register.
  assert.equal(await status('/export.csv?kind=orders&from=2028-01-01&to=2028-12-31'), 200);
  assert.equal(await status('/export.csv?kind=orders&from=2028-01-01&to=2029-01-01'), 400);
});
