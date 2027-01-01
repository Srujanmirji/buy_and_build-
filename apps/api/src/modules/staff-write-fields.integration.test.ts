import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { buildApp, firstValue, seed, SWEEP_ENV } from '../test-support/whole-app.js';
import { NotificationsRepository } from './notifications/notifications.repository.js';
import { NotificationsService } from './notifications/notifications.service.js';

/**
 * What staff change, and what a shop changes about its products and prices, sent to two
 * copies of one database: as it is to the first, and with fields the route does not own to
 * the second. After each write both must hold the same. The customers' own writes are in
 * write-fields.integration.test.ts and extra-fields.integration.test.ts.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

type Body = Record<string, unknown>;
type Write = {
  as: 'admin' | 'seller' | 'driver';
  method: 'POST' | 'PUT' | 'PATCH';
  path: string;
  /** Every field the route takes, so that each extra beside it is one it does not. */
  body: Body;
  /** The list in the body whose rows get the extras too. */
  rows?: string;
};

/** Every table's rows. Left out: the pincodes, 19,000 rows of reference data nobody writes. */
async function rowsOf(pg: PGlite) {
  const tables = await pg.query<{ name: string }>(
    `select format('%I.%I', schemaname, tablename) as name from pg_tables
     where schemaname not in ('pg_catalog', 'information_schema', 'drizzle')
       and (schemaname, tablename) <> ('geo', 'pincodes') order by 1`,
  );
  const { rows } = await pg.query<{ name: string; row: string }>(
    tables.rows
      .map(({ name }) => `select '${name}' as name, to_jsonb(r)::text as row from ${name} r`)
      .join(' union all '),
  );
  return rows;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const TIMESTAMP = /\d{4}-\d\d-\d\d[T ]\d\d:\d\d:[\d.]+(?:[+-]\d\d:\d\d|Z)?/g;
const DAY_MS = 86_400_000;

/** The same text for what no two runs share: the ids just made up, and the time now. */
function settle(row: string, known: ReadonlySet<string>) {
  return row
    .replace(UUID, (id) => (known.has(id) ? id : '(new id)'))
    .replace(TIMESTAMP, (at) => (Math.abs(Date.now() - Date.parse(at)) < DAY_MS ? '(now)' : at));
}

const dump = async (pg: PGlite, known: ReadonlySet<string>) =>
  (await rowsOf(pg)).map(({ name, row }) => `${name} ${settle(row, known)}`).sort();

test('staff and shop writes ignore fields they do not own', async (t) => {
  const saved = Object.keys(SWEEP_ENV).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, SWEEP_ENV);
  const storageDirs = await Promise.all([0, 1].map(() => mkdtemp(join(tmpdir(), 'bnb-staff-'))));
  t.after(async () => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await Promise.all(storageDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  // A refund asks Cashfree: here nobody answers, and it stays pending.
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('no network in this test');
  });

  const plain = track(new PGlite({ extensions: { pg_trgm } }));
  await migrate(drizzle(plain), { migrationsFolder });
  const ids = await seed(plain, storageDirs[0]!);
  const one = async (sql: string) => (await firstValue(plain, sql))!;
  const userId = (name: string) =>
    one(`select id from identity.users where full_name = 'Person ${name}'`);

  const category = await one(`select category from catalogue.skus where sku_code = 'SKU-7Q'`);
  await plain.exec(`
    insert into catalogue.brands (slug, name) values ('spare', 'Spare Brand'), ('double', 'Double Brand');
    insert into catalogue.subcategories (slug, category_slug, name) values ('fields_shelf', '${category}', 'Fields Shelf');
    insert into catalogue.skus (sku_code, name, category, brand, unit)
      select 'fields-' || i, 'Fields Cement ' || i, '${category}', 'spare', 'bag' from generate_series(1, 4) i;
    insert into catalogue.subcategory_suggestions (sku_id, category_slug, subcategory_slug, matched)
      select id, '${category}', 'fields_shelf', 'cement' from catalogue.skus where sku_code = 'fields-1';
    insert into catalogue.product_group_suggestions (name, category, brand, option_names, options, fingerprint)
      values ('Fields Group', '${category}', 'spare', '{Size}', '[]', 'fields');
    insert into orders.unapplied_payments (gateway_order_id, gateway_payment_id, amount_paise, reason)
      values ('gw-a', 'gw-pay-a', 40000, 'order_cancelled'), ('gw-b', 'gw-pay-b', 40000, 'order_cancelled');
    insert into payouts.ledger_entries (seller_id, entry_type, amount_paise, gross_paise, commission_paise, order_id, note)
      select seller_id, 'sale', 40000, 40000, 0, id, 'Sale' from orders.orders where order_code = 'ORD-2026-000901';
    update identity.agent_applications set rera_number = 'PRM/KA/RERA/2', rera_state = 'Karnataka' where reference_number = 'AGT-7Q';
    update trades.provider_verification_checks set uploaded_at = '2026-01-01T00:00:00Z';
  `);
  const sku = (n: number) => one(`select id from catalogue.skus where sku_code = 'fields-${n}'`);
  const [sku1, sku2, sku3, sku4] = [await sku(1), await sku(2), await sku(3), await sku(4)];
  const listing = (n: number) =>
    one(`select id from estate.listings where listing_code = 'PROP-2026-00090${n}'`);
  const pendingProject = await one(
    `select id from estate.projects where project_code = 'PRJ-2026-000902'`,
  );
  const builderId = await one('select id from estate.builders');
  const waitingSeller = await one(
    `select id from identity.seller_applications where reference_number = 'SELW-7Q'`,
  );
  const approvedAgent = await one(
    `select id from identity.agent_applications where reference_number = 'AGB-7Q'`,
  );
  const response = await one(
    `select response_id from estate.requirement_reports where response_id is not null`,
  );
  const enquiryId = await one('select id from orders.material_enquiries');
  const rivalSeller = await one(
    `select id from identity.sellers where business_name = 'Rival Traders'`,
  );
  const [ticketId, providerEnquiry, suggestion, groupSuggestion, leadEnquiry] = [
    await one('select id from support.tickets'),
    await one('select id from trades.provider_enquiries'),
    await one('select id from catalogue.subcategory_suggestions'),
    await one('select id from catalogue.product_group_suggestions'),
    await one('select enquiry_id from reveals.lead_reports'),
  ];
  const [unappliedA, unappliedB] = [
    await one(`select id from orders.unapplied_payments where gateway_order_id = 'gw-a'`),
    await one(`select id from orders.unapplied_payments where gateway_order_id = 'gw-b'`),
  ];

  // Nobody below writes about this person, so an id that sticks always shows.
  const other = await userId('provider2');
  const at = '2020-01-01T00:00:00.000Z';
  const EXTRA: Body = {
    ...Object.fromEntries(
      [
        ...['id', 'userId', 'ownerId', 'postedByUserId', 'managedByUserId', 'customerId'],
        ...['createdBy', 'updatedBy', 'reviewedBy', 'respondedBy', 'handledBy', 'settledBy'],
        ...['decidedBy', 'requestedBy', 'adminId', 'adminUserId', 'actorUserId', 'user_id'],
      ].map((name) => [name, other]),
    ),
    ...Object.fromEntries(
      [
        ...['reviewedAt', 'publishedAt', 'verifiedAt', 'bnbVerifiedAt', 'reraVerifiedAt'],
        ...['disabledAt', 'blockedAt', 'removedAt', 'settledAt', 'decidedAt', 'paidAt'],
        ...['payoutReleaseAt', 'createdAt', 'updatedAt', 'startsAt', 'endsAt'],
      ].map((name) => [name, at]),
    ),
    ...Object.fromEntries(
      [
        ...['pricePaise', 'mrpPaise', 'baseFeePaise', 'deliveryFeePaise', 'freeAbovePaise'],
        ...['amountPaise', 'totalPaise', 'commissionPaise', 'commissionBp', 'gstRateBp'],
        ...['points', 'stockQty', 'refundAttempts'],
      ].map((name) => [name, 1]),
    ),
    ...Object.fromEntries(
      [
        ...['isVerified', 'is_verified', 'isApproved', 'isRemoved', 'isDisabled', 'isBlocked'],
        ...['isRedemptionBlocked', 'isQrVerified', 'verifier', 'driver'],
      ].map((name) => [name, true]),
    ),
    ...Object.fromEntries(
      ['slug', 'skuCode', 'listingCode', 'agentCode', 'referenceNumber', 'orderCode'].map(
        (name) => [name, 'extra'],
      ),
    ),
    sellerId: rivalSeller,
    skuId: sku4,
    role: 'admin',
    staffRoles: ['head_admin'],
    status: 'suspended',
    paymentStatus: 'refunded',
    isActive: false,
    phone: '+910000000000',
    sortOrder: 99,
    ratingSum: 500,
    ratingCount: 100,
    impressions: 9999,
    clicks: 9999,
    storageKey: 'kyc/extra.pdf',
    imageKey: 'kyc/extra.pdf',
  };

  const reason = 'Checked for the fields test';
  const product = {
    category,
    subcategory: null,
    productType: null,
    brand: 'spare',
    unit: 'bag',
    gstRateBp: 1800,
    specification: 'Grade 53',
    specs: [{ label: 'Weight', value: '50 kg' }],
    description: 'Plain cement.',
    features: ['Sets fast'],
    images: [],
    hsnCode: '2523',
    imageUrl: null,
    badge: null,
    deliveryTime: null,
    isQrVerified: false,
    isActive: true,
  };
  const group = { name: 'Fields Options', category, brand: 'spare', optionNames: ['Size'] };
  const definition = {
    name: 'Fields service',
    description: 'A service for the fields test',
    isActive: true,
  };
  const ad = {
    placement: 'property_search_inline',
    advertiserName: 'Fields Advertiser',
    headline: 'Fields headline',
    ctaLabel: 'See',
    targetUrl: 'https://example.test/fields',
    city: 'Hubballi',
    startsAt: '2021-01-01T00:00:00.000Z',
    endsAt: '2098-01-01T00:00:00.000Z',
  };
  const sheetRow = {
    skuCode: 'fields-2',
    description: 'From the sheet.',
    features: ['Strong'],
    specs: [{ label: 'Weight', value: '25 kg' }],
    hsnCode: '2523',
  };

  const admin = (method: Write['method'], path: string, body: Body = {}, rows?: string): Write => ({
    as: 'admin',
    method,
    path,
    body,
    rows,
  });
  const shop = (method: Write['method'], path: string, body: Body, rows?: string): Write => ({
    ...admin(method, path, body, rows),
    as: 'seller',
  });
  const reports = (path: string, subjectId: string) =>
    admin('POST', `${path}/admin/reports/resolve`, { subjectId, decision: 'actioned', reason });

  const writes: Write[] = [
    // --- a shop's products and prices ---
    shop(
      'PUT',
      '/v1/seller/products',
      { offers: [{ skuId: sku1, pricePaise: 50000, stockQty: 20, dispatchDays: 2 }] },
      'offers',
    ),
    shop('POST', '/v1/seller/offers', {
      skuId: sku2,
      pricePaise: 60000,
      mrpPaise: 70000,
      minOrderQty: 5,
      stockQty: 30,
      inStock: true,
      dispatchDays: 3,
      isActive: true,
    }),
    shop('POST', '/v1/seller/products/remove', { skuIds: [sku1] }),
    shop('PUT', '/v1/seller/pincodes', { pincodes: ['580021', '580020'] }),
    shop('PUT', '/v1/seller/delivery', { deliveryFeePaise: 5000, freeAbovePaise: 900000 }),
    shop('POST', `/v1/seller/enquiries/${enquiryId}/status`, { status: 'called' }),

    // --- the catalogue ---
    admin('POST', '/v1/admin/categories', {
      slug: 'fields_category',
      name: 'Fields Category',
      sortOrder: 5,
      isActive: true,
    }),
    admin('POST', '/v1/admin/subcategories', {
      slug: 'fields_type',
      categorySlug: category,
      parentSlug: 'fields_shelf',
      name: 'Fields Type',
      sortOrder: 5,
      isActive: true,
    }),
    admin('POST', '/v1/admin/subcategory-suggestions/decide', {
      ids: [suggestion],
      decision: 'approve',
    }),
    admin('POST', '/v1/admin/brands', {
      slug: 'fields_brand',
      name: 'Fields Brand',
      sortOrder: 5,
      isActive: true,
    }),
    admin('POST', '/v1/admin/brands/merge', { from: 'double', into: 'spare' }),
    admin('POST', '/v1/admin/products', {
      ...product,
      id: '',
      skuCode: 'fields-new',
      name: 'Fields New Cement',
    }),
    admin('POST', '/v1/admin/products', {
      ...product,
      id: sku3,
      skuCode: 'fields-3',
      name: 'Fields Cement renamed',
    }),
    admin('POST', '/v1/admin/products/gst', { gstRateBp: 2800, ids: [sku2] }),
    admin('POST', '/v1/admin/products/details', { items: [sheetRow] }, 'items'),
    admin(
      'POST',
      '/v1/admin/products/import',
      {
        items: [
          {
            ...sheetRow,
            skuCode: 'fields-imported',
            name: 'Fields Imported Cement',
            brandName: 'Fields Brand',
            category,
            subcategory: 'fields_shelf',
            productType: 'fields_type',
            specification: 'Grade 43',
            unit: 'bag',
            gstRateBp: 1800,
            group: null,
          },
        ],
      },
      'items',
    ),
    admin('POST', '/v1/admin/products/visibility', { ids: [sku2], isActive: false }),
    admin(
      'POST',
      '/v1/admin/product-groups',
      { ...group, id: '', isActive: true, options: [{ skuId: sku3, values: { Size: '50 kg' } }] },
      'options',
    ),
    admin('POST', `/v1/admin/product-group-suggestions/${groupSuggestion}/dismiss`),

    // --- ads and services ---
    admin('POST', '/v1/ads/admin', ad),
    admin('PATCH', `/v1/ads/admin/${ids.adId}`, { ...ad, isActive: true }),
    admin('POST', '/v1/services/admin/catalogue', {
      ...definition,
      id: 'fields_service',
      category: 'plumbers',
      categoryName: 'Plumbers',
      group: 'Repairs',
      mode: 'quote',
      niche: 'repair',
    }),
    admin('PUT', '/v1/services/admin/catalogue/plumbers', definition),
    admin('PUT', `/v1/services/admin/enquiries/${providerEnquiry}`, {
      status: 'contacted',
      reason,
    }),
    admin('PUT', `/v1/services/admin/providers/${ids.providerId}/checks/${ids.checkKind}`, {
      status: 'rejected',
      note: reason,
      uploadedAt: '2026-01-01T00:00:00.000Z',
    }),
    // isVerified is in the contract for older admin pages, and ignored.
    admin('PUT', `/v1/services/admin/providers/${ids.providerId}`, { status: 'paused', reason }),

    // --- homes, projects and requirements ---
    admin('PATCH', `/v1/listings/admin/${await listing(3)}/moderate`, {
      decision: 'approve',
      reviewerFeedback: reason,
    }),
    admin('POST', `/v1/listings/admin/${await listing(2)}/take-down`, { reason }),
    admin('POST', `/v1/listings/admin/${ids.listingId}/photos/${ids.photoId}/remove`, { reason }),
    admin('POST', `/v1/listings/admin/${ids.listingId}/documents/review`, {
      outcome: 'more_needed',
      reason,
    }),
    admin('PATCH', `/v1/listings/admin/${ids.listingId}/verification`, {
      isVerified: true,
      reason,
    }),
    admin('POST', `/v1/listings/admin/${ids.listingId}/reports/resolve`, {
      decision: 'dismiss',
      reviewerFeedback: reason,
    }),
    admin('PATCH', `/v1/projects/admin/${pendingProject}/moderate`, {
      decision: 'request_changes',
      reviewerFeedback: reason,
    }),
    admin('POST', `/v1/projects/admin/${ids.projectId}/rera-verified`, {
      isVerified: false,
      reraNumber: 'PRM/KA/RERA/1',
      reraState: 'Karnataka',
    }),
    admin('POST', `/v1/projects/admin/builders/${builderId}/verified`, { isVerified: false }),
    admin('POST', '/v1/projects/admin/reports/resolve', {
      subjectType: 'project',
      subjectId: ids.projectId,
      decision: 'actioned',
    }),
    reports('/v1/listings/requirements', ids.requirementId),
    reports('/v1/listings/requirement-responses', response),
    reports('/v1/contact-reveals/received', leadEnquiry),
    reports('/v1/providers', ids.providerId),
    reports('/v1/catalogue', await one(`select sku_id from catalogue.product_reports`)),
    reports('/v1/catalogue/sellers', ids.sellerId),
    admin('POST', `/v1/listings/requirements/${ids.requirementId}/remove`, { reason }),

    // --- applications, shops and agents ---
    admin('POST', `/v1/admin/seller-applications/${waitingSeller}/review`, {
      decision: 'approved',
      feedback: reason,
    }),
    admin('PATCH', `/v1/admin/sellers/${ids.sellerId}/commission`, { commissionBp: 700 }),
    admin('PATCH', `/v1/admin/sellers/${ids.sellerId}/status`, { status: 'active', reason }),
    admin('POST', `/v1/agent-applications/admin/${ids.agentApplicationId}/rera-verified`, {
      isVerified: true,
      reraNumber: 'PRM/KA/RERA/2',
      reraState: 'Karnataka',
    }),
    admin('POST', `/v1/agent-applications/admin/${ids.agentApplicationId}/review`, {
      decision: 'more_info_required',
      feedback: reason,
    }),
    admin('POST', `/v1/agent-applications/admin/${approvedAgent}/designation`, {
      grant: true,
      reason,
    }),
    admin('PATCH', '/v1/referral/admin/settings', {
      withdrawalThresholdPoints: 700,
      isRedemptionPausedGlobally: false,
    }),
    admin('PATCH', '/v1/referral/admin/agents/BNBAUDIT7', {
      isRedemptionBlocked: true,
      isRemoved: false,
    }),
    admin('PATCH', `/v1/referral/admin/withdrawals/${ids.withdrawalId}`, {
      status: 'paid',
      note: reason,
      transferReference: 'UTR-FIELDS-1',
    }),

    // --- money: a delivery made, its payout, and money given back ---
    admin('POST', '/v1/admin/payouts/settings', { holdDays: 0 }),
    {
      ...admin('POST', '/v1/delivery/orders/ORD-2026-000901/deliver', { deliveryCode: '1234' }),
      as: 'driver',
    },
    admin('POST', '/v1/admin/payouts', {
      payoutId: '00000000-0000-4000-8000-000000000001',
      sellerId: ids.sellerId,
      orderCodes: ['ORD-2026-000901'],
      reference: 'UTR-FIELDS-2',
      amountPaise: 40000,
    }),
    admin('POST', '/v1/admin/orders/ORD-2026-000902/refunds', {
      refundId: 'rffieldstest1',
      amountPaise: 10000,
      reason,
    }),
    admin('POST', `/v1/admin/unapplied-payments/${unappliedA}/resolve`, { note: reason }),
    admin('PUT', '/v1/admin/premium', {
      pricePaise: 20000,
      ownerPricePaise: 30000,
      freeTrialMonths: 2,
      freeMonthlyReveals: 4,
      memberMonthlyReveals: 40,
      isEnabled: true,
      isBillingEnabled: false,
      isOwnerBillingEnabled: false,
    }),
    admin('PUT', '/v1/admin/ordering', { isOpen: false }),
    admin('PUT', '/v1/admin/delivery-areas/580021', {
      baseFeePaise: 7000,
      freeAbovePaise: 800000,
      isServiceable: true,
    }),

    // --- accounts and tickets ---
    admin('POST', `/v1/admin/support-tickets/${ticketId}/respond`, {
      status: 'answered',
      note: 'Please try again now.',
    }),
    admin('POST', `/v1/admin/users/${await userId('quiet')}/blocked`, { isBlocked: true, reason }),
    admin('POST', `/v1/admin/users/${await userId('inApp')}/disabled`, {
      isDisabled: true,
      reason,
    }),
    admin('PUT', `/v1/admin/users/${await userId('stranger')}/staff-roles`, {
      staffRoles: ['support'],
    }),
    admin('POST', `/v1/admin/users/${await userId('buyer')}/driver`, { driver: true }),
    admin('POST', `/v1/admin/users/${await userId('agent')}/role`, { verifier: true }),
    // Last, as the payment it is about stays with Cashfree.
    admin('POST', `/v1/admin/unapplied-payments/${unappliedB}/refund`),
  ];

  const known = new Set((await rowsOf(plain)).flatMap(({ row }) => row.match(UUID) ?? []));
  await cp(storageDirs[0]!, storageDirs[1]!, { recursive: true });
  const extended = track((await plain.clone()) as PGlite);
  const ports = [plain, extended].map((pg, index) => {
    const server = buildApp(
      drizzle(pg) as never,
      storageDirs[index]!,
      new NotificationsService(new NotificationsRepository()),
    ).listen(0);
    t.after(() => server.close());
    return (server.address() as AddressInfo).port;
  });

  const withExtras = ({ body, rows }: Write): Body => ({
    ...EXTRA,
    ...body,
    ...(rows && { [rows]: (body[rows] as Body[]).map((row) => ({ ...EXTRA, ...row })) }),
  });

  const problems: string[] = [];
  let before = await dump(plain, known);
  assert.deepEqual(await dump(extended, known), before, 'the two copies start the same');
  for (const [index, write] of writes.entries()) {
    const label = `${write.as} ${write.method} ${write.path}`;
    for (const [port, body] of [
      [ports[0], write.body],
      [ports[1], withExtras(write)],
    ] as const) {
      const answer = await realFetch(`http://127.0.0.1:${port}${write.path}`, {
        method: write.method,
        headers: {
          // The per-address write limit is not what is under test.
          'x-real-ip': `10.8.1.${index + 1}`,
          authorization: `Bearer token-${write.as}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const text = await answer.text();
      if (!answer.ok) problems.push(`${label} -> ${answer.status} ${text.slice(0, 250)}`);
    }
    const [after, beside] = [await dump(plain, known), await dump(extended, known)];
    if (isDeepStrictEqual(after, before)) problems.push(`${label} changed nothing at all`);
    if (!isDeepStrictEqual(beside, after)) {
      const extra = beside.filter((row) => !after.includes(row));
      const missing = after.filter((row) => !beside.includes(row));
      problems.push([`${label}, with the extras:`, ...extra, 'without:', ...missing].join('\n  '));
    }
    before = after;
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});
