import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import type { StaffRole } from '@buybuild/contracts/types';
import express from 'express';
import pino from 'pino';

import { createErrorHandler } from '../../platform/http/error.middleware.js';
import type { IdentityRepository, IdentityUser } from '../identity/identity.repository.js';
import { IdentityService } from '../identity/identity.service.js';
import type { AdminRepository } from './admin.repository.js';
import { createAdminRouter } from './admin.routes.js';
import type { AuditRepository } from './audit.repository.js';

const USER_ID = '22222222-2222-2222-2222-222222222222';
const HEAD_ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const PROTECTED_HEAD_ADMIN_ID = '99999999-9999-9999-9999-999999999999';
const SELLER_ID = '33333333-3333-3333-3333-333333333333';
const REVIEWER_ID = '55555555-5555-5555-5555-555555555555';
const REVIEWER_PHONE = '+919999900002';

function makeApp(
  callerRoles: StaffRole[],
  {
    callerPhone = '+919845099999',
    auditDown = false,
    headAdminPhones = ['+919800099999'],
  } = {},
) {
  const callerId = '44444444-4444-4444-4444-444444444444';
  /** Every write that reached a repository or service. */
  const writes: string[] = [];
  const usersById = new Map<
    string,
    {
      id: string;
      phone: string;
      fullName: string | null;
      role: IdentityUser['role'];
      disabledAt: Date | null;
      blockedAt: Date | null;
      blockedReason: string | null;
      staffRoles: StaffRole[];
    }
  >([
    [
      REVIEWER_ID,
      {
        id: REVIEWER_ID,
        phone: REVIEWER_PHONE,
        fullName: 'Store Reviewer',
        role: 'buyer',
        disabledAt: null,
        blockedAt: null,
        blockedReason: null,
        staffRoles: [],
      },
    ],
    [
      USER_ID,
      {
        id: USER_ID,
        phone: '+919845000002',
        fullName: 'Ravi Buyer',
        role: 'buyer',
        disabledAt: null,
        blockedAt: null,
        blockedReason: null,
        staffRoles: [],
      },
    ],
    [
      HEAD_ADMIN_ID,
      {
        id: HEAD_ADMIN_ID,
        phone: '+919845000001',
        fullName: 'Another Head Admin',
        role: 'buyer',
        disabledAt: null,
        blockedAt: null,
        blockedReason: null,
        staffRoles: ['head_admin'],
      },
    ],
    [
      PROTECTED_HEAD_ADMIN_ID,
      {
        id: PROTECTED_HEAD_ADMIN_ID,
        phone: '+919800099999',
        fullName: 'Protected Owner',
        role: 'buyer',
        disabledAt: null,
        blockedAt: null,
        blockedReason: null,
        staffRoles: ['head_admin'],
      },
    ],
  ]);

  const identityRepo = {
    async findUserBySessionToken(): Promise<IdentityUser & { sessionCreatedAt: Date }> {
      return {
        id: callerId,
        phone: callerPhone,
        fullName: 'Caller',
        role: 'buyer',
        buyerRole: null,
        pincode: null,
        isOnboarded: true,
        disabledAt: null,
        blockedAt: null,
        blockedReason: null,
        staffRoles: callerRoles,
        sessionCreatedAt: new Date(),
      };
    },
  } as unknown as IdentityRepository;

  const identity = new IdentityService(
    identityRepo,
    async () => '+919845099999',
    undefined,
    { phone: REVIEWER_PHONE, code: '804713' },
    headAdminPhones,
  );

  const adminRepo = {
    async getOverview() {
      return {
        userCount: 1,
        publishedListings: 0,
        awaitingReview: 0,
        providerCount: 0,
        orderCount: 0,
        revenuePaise: 0,
        netRevenuePaise: 0,
        refundedPaise: 0,
        agentCount: 0,
        outstandingCommissionPoints: 0,
        pendingKycCount: 0,
        pendingSellerKycCount: 0,
        pendingAgentKycCount: 0,
        pendingProjectsCount: 0,
        openAbuseCount: 0,
        openSupportCount: 0,
        urgentSupportCount: 0,
        openUnappliedPaymentsCount: 0,
        pendingWithdrawalsCount: 0,
        disputedServiceJobsCount: 0,
        sellersMissingCommissionCount: 0,
      };
    },
    async listUsers() {
      return [];
    },
    async findUser(id: string) {
      return usersById.get(id) ?? null;
    },
    async setUserDisabled(id: string, disabledAt: Date | null) {
      const u = usersById.get(id);
      if (!u) return null;
      writes.push('disabled');
      u.disabledAt = disabledAt;
      return { id, disabledAt };
    },
    async setUserBlocked(id: string, blockedAt: Date | null, reason: string | null) {
      const u = usersById.get(id);
      if (!u) return null;
      writes.push('blocked');
      u.blockedAt = blockedAt;
      u.blockedReason = reason;
      return { id, blockedAt, blockedReason: reason };
    },
    async setStaffRoles(id: string, roles: StaffRole[]) {
      const u = usersById.get(id);
      if (!u) return null;
      u.staffRoles = roles;
      return { id, staffRoles: roles };
    },
    async setDriver(id: string, driver: boolean) {
      const u = usersById.get(id);
      if (!u || (u.role !== 'buyer' && u.role !== 'driver')) return null;
      u.role = driver ? 'driver' : 'buyer';
      return { id, role: u.role };
    },
    async setVerifier(id: string, verifier: boolean) {
      const u = usersById.get(id);
      if (!u) return null;
      u.role = verifier ? 'verifier' : 'buyer';
      return { id, role: u.role };
    },
    async getLedger() {
      return {
        collectedPaise: 0,
        collectedThisMonthPaise: 0,
        awaitingPaymentPaise: 0,
        paidOrderCount: 0,
        unpaidOrderCount: 0,
        refundedPaise: 0,
        contactRevealsThisMonth: 0,
        contactRevealsAllTime: 0,
        recentOrders: [],
      };
    },
  } as unknown as AdminRepository;

  const audits: string[] = [];
  /** The same entries in full, for what they keep. */
  const entries: { action: string; detail?: Record<string, unknown> }[] = [];
  const audit = {
    async list() {
      return [];
    },
    async record(e: { action: string }) {
      audits.push(e.action);
    },
    async recordBefore(e: { action: string; detail?: Record<string, unknown> }) {
      if (auditDown) throw new Error('audit table unreachable');
      audits.push(e.action);
      entries.push(e);
    },
  } as unknown as AuditRepository;

  const router = createAdminRouter(
    adminRepo,
    identity,
    audit,
    {
      listDeliveryRates: async () => [],
      findByPincode: async () => {
        throw new Error('unused');
      },
      upsertDeliveryRate: async () => {
        throw new Error('unused');
      },
      deleteDeliveryRate: async () => {
        throw new Error('unused');
      },
    },
    {
      getForAdmin: async () => ({
        isEnabled: false,
        pricePaise: 49900,
        freeTrialMonths: 3,
        freeMonthlyReveals: 5,
        memberMonthlyReveals: 50,
        isBillingEnabled: false,
        isOwnerBillingEnabled: false,
        ownerPricePaise: 49900,
        previousPricePaise: null,
        priceChangedAt: null,
        updatedAt: new Date().toISOString(),
      }),
      save: async () => ({
        isEnabled: false,
        pricePaise: 49900,
        freeTrialMonths: 3,
        freeMonthlyReveals: 5,
        memberMonthlyReveals: 50,
        isBillingEnabled: false,
        isOwnerBillingEnabled: false,
        ownerPricePaise: 49900,
        previousPricePaise: null,
        priceChangedAt: null,
        updatedAt: new Date().toISOString(),
      }),
    },
    {
      documentsForReview: async () => [],
      listForReview: async () => [],
      listSellers: async () => [],
      readDocumentForReview: async () => {
        throw new Error('unused');
      },
      review: async () => {
        throw new Error('unused');
      },
      setCommission: async (id: string, body: unknown) => ({
        id: (writes.push('commission'), id),
        businessName: 'Test Seller',
        commissionBp: (body as { commissionBp: number }).commissionBp,
      }),
      setStatus: async (id: string, body: unknown) => {
        writes.push('seller status');
        const b = body as { status: 'active' | 'suspended'; reason?: string };
        return {
          id,
          businessName: 'Test Seller',
          status: b.status,
          reason: b.reason ?? 'Policy violation',
        };
      },
    },
    { listForReview: async () => [], respond: async () => { throw new Error('unused'); } },
    {
      allCategories: async () => [],
      brands: async () => [],
      mergeBrands: async () => ({ moved: 0, into: '' }),
      products: async () => ({ items: [], total: 0, page: 1, limit: 50, needsBrandCount: 0, needsGstCount: 0 }),
      saveBrand: async () => { throw new Error('unused'); },
      saveCategory: async () => { throw new Error('unused'); },
      saveProduct: async () => { throw new Error('unused'); },
      setGst: async () => ({ updated: 0 }),
      productGroups: async () => ({ items: [] }),
      saveProductGroup: async () => { throw new Error('unused'); },
      productGroupSuggestions: async () => ({ items: [] }),
      dismissProductGroupSuggestion: async () => undefined,
      subcategories: async () => [],
      saveSubcategory: async () => { throw new Error('unused'); },
      subcategorySuggestions: async () => ({ items: [], total: 0, page: 1, limit: 100 }),
      decideSubcategorySuggestions: async () => ({ decided: 0 }),
    },
    {
      balances: async () => [],
      due: async () => ({ items: [], total: 0, owedBackPaise: null, page: 1, limit: 200 }),
      history: async () => ({ items: [], total: 0, page: 1, limit: 25 }),
      record: async () => { throw new Error('unused'); },
      setHoldDays: async () => ({ holdDays: 3 }),
      settings: async () => ({ holdDays: 3 }),
    },
    { refund: async () => { throw new Error('unused'); } },
    { list: async () => [], refund: async () => { throw new Error('unused'); }, resolve: async () => { throw new Error('unused'); } },
  );

  const app = express();
  app.use(express.json());
  app.use('/v1/admin', router);
  app.use(createErrorHandler(pino({ level: 'silent' })));
  return { app, audits, entries, writes };
}

async function call(app: express.Express, method: string, path: string, body?: unknown) {
  const server = app.listen(0);
  await once(server, 'listening');
  const port = (server.address() as { port: number }).port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        Authorization: 'Bearer test-token',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  } finally {
    server.close();
  }
}

test('finance can view ledger and sellers, but cannot edit commission, premium, payout hold days, or disable users', async () => {
  const { app } = makeApp(['finance']);
  assert.equal((await call(app, 'GET', '/v1/admin/ledger')).status, 200);
  assert.equal((await call(app, 'GET', '/v1/admin/sellers')).status, 200);
  assert.equal((await call(app, 'GET', '/v1/admin/payouts/balances')).status, 200);
  assert.equal((await call(app, 'GET', '/v1/admin/payouts/history')).status, 200);

  assert.equal(
    (await call(app, 'PATCH', `/v1/admin/sellers/${SELLER_ID}/commission`, { commissionBp: 250 })).status,
    403,
  );
  assert.equal((await call(app, 'POST', '/v1/admin/payouts/settings', { holdDays: 2 })).status, 403);
  assert.equal((await call(app, 'PUT', '/v1/admin/premium', {})).status, 403);
  assert.equal(
    (await call(app, 'POST', `/v1/admin/users/${USER_ID}/disabled`, { isDisabled: true, reason: 'Fake listings' })).status,
    403,
  );
  assert.equal((await call(app, 'GET', '/v1/admin/audit-log')).status, 403);
  assert.equal((await call(app, 'GET', '/v1/admin/seller-applications')).status, 403);
});

test('support can block a buyer with a reason, cannot block staff, and cannot disable accounts', async () => {
  const { app, audits } = makeApp(['support']);
  const blocked = await call(app, 'POST', `/v1/admin/users/${USER_ID}/blocked`, {
    isBlocked: true,
    reason: 'Abusive messages to sellers',
  });
  assert.equal(blocked.status, 200);
  assert.ok(audits.includes('user.blocked'));

  const blockStaff = await call(app, 'POST', `/v1/admin/users/${HEAD_ADMIN_ID}/blocked`, {
    isBlocked: true,
    reason: 'Should be refused',
  });
  assert.equal(blockStaff.status, 409);

  const disable = await call(app, 'POST', `/v1/admin/users/${USER_ID}/disabled`, {
    isDisabled: true,
    reason: 'Fake listings',
  });
  assert.equal(disable.status, 403);
});

test('moderator and catalogue_ops can suspend sellers but only head_admin can set commission', async () => {
  const mod = makeApp(['moderator']);
  assert.equal(
    (
      await call(mod.app, 'PATCH', `/v1/admin/sellers/${SELLER_ID}/status`, {
        status: 'suspended',
        reason: 'Counterfeit cement complaints',
      })
    ).status,
    200,
  );
  assert.equal(
    (await call(mod.app, 'PATCH', `/v1/admin/sellers/${SELLER_ID}/commission`, { commissionBp: 300 })).status,
    403,
  );

  const ops = makeApp(['catalogue_ops']);
  assert.equal(
    (await call(ops.app, 'POST', `/v1/admin/users/${USER_ID}/driver`, { driver: true })).status,
    200,
  );
  assert.equal(
    (await call(ops.app, 'PATCH', `/v1/admin/sellers/${SELLER_ID}/commission`, { commissionBp: 300 })).status,
    403,
  );
});

test('head_admin can set commission and staff roles, and protected head_admin cannot be disabled or demoted', async () => {
  const { app } = makeApp(['head_admin']);
  assert.equal(
    (await call(app, 'PATCH', `/v1/admin/sellers/${SELLER_ID}/commission`, { commissionBp: 250 })).status,
    200,
  );
  assert.equal(
    (await call(app, 'PUT', `/v1/admin/users/${USER_ID}/staff-roles`, { staffRoles: ['verifier', 'moderator'] }))
      .status,
    200,
  );
  assert.equal(
    (await call(app, 'POST', `/v1/admin/users/${USER_ID}/disabled`, { isDisabled: true, reason: 'Fake listings' })).status,
    200,
  );

  // Nobody can disable any head_admin
  const disableHead = await call(app, 'POST', `/v1/admin/users/${HEAD_ADMIN_ID}/disabled`, {
    isDisabled: true,
    reason: 'Fake listings',
  });
  assert.equal(disableHead.status, 409);

  // Env-protected head_admin (Protected Owner) cannot have head_admin removed
  const demoteProtected = await call(
    app,
    'PUT',
    `/v1/admin/users/${PROTECTED_HEAD_ADMIN_ID}/staff-roles`,
    { staffRoles: ['finance'] },
  );
  assert.equal(demoteProtected.status, 409);
});

test('the reviewer number can be given neither a staff role nor the verifier role', async () => {
  const { app, audits } = makeApp(['head_admin']);
  const staff = await call(app, 'PUT', `/v1/admin/users/${REVIEWER_ID}/staff-roles`, {
    staffRoles: ['support'],
  });
  assert.equal(staff.status, 409);
  assert.equal((staff.json as { code?: string }).code, 'REVIEWER_ACCOUNT');

  const verifier = await call(app, 'POST', `/v1/admin/users/${REVIEWER_ID}/role`, {
    verifier: true,
  });
  assert.equal(verifier.status, 409);
  assert.equal((verifier.json as { code?: string }).code, 'REVIEWER_ACCOUNT');
  assert.deepEqual(audits, []);

  // Taking roles away stays possible.
  assert.equal(
    (await call(app, 'PUT', `/v1/admin/users/${REVIEWER_ID}/staff-roles`, { staffRoles: [] }))
      .status,
    200,
  );
});

test('the overview sends money figures to finance and head admins only', async () => {
  const money = ['revenuePaise', 'refundedPaise', 'netRevenuePaise', 'outstandingCommissionPoints'];
  for (const role of ['verifier', 'moderator', 'support', 'catalogue_ops'] as const) {
    const res = await call(makeApp([role]).app, 'GET', '/v1/admin/overview');
    assert.equal(res.status, 200);
    assert.deepEqual(money.filter((key) => key in (res.json as object)), [], role);
    assert.equal((res.json as { userCount: number }).userCount, 1);
  }
  for (const role of ['finance', 'head_admin'] as const) {
    const res = await call(makeApp([role]).app, 'GET', '/v1/admin/overview');
    assert.deepEqual(money.filter((key) => key in (res.json as object)), money, role);
  }
});

test('block, disable, seller status and commission change nothing when the audit entry cannot be written', async () => {
  const changes = [
    ['POST', `/v1/admin/users/${USER_ID}/blocked`, { isBlocked: true, reason: 'Abusive messages' }],
    ['POST', `/v1/admin/users/${USER_ID}/disabled`, { isDisabled: true, reason: 'Fake listings' }],
    ['PATCH', `/v1/admin/sellers/${SELLER_ID}/status`, { status: 'suspended', reason: 'Complaints' }],
    ['PATCH', `/v1/admin/sellers/${SELLER_ID}/commission`, { commissionBp: 250 }],
  ] as const;
  for (const [method, path, body] of changes) {
    const { app, writes } = makeApp(['head_admin'], { auditDown: true });
    const res = await call(app, method, path, body);
    assert.equal(res.status, 503, path);
    assert.deepEqual(writes, [], path);
  }
});

test('an invalid commission is refused without an audit entry', async () => {
  const { app, audits, writes } = makeApp(['head_admin']);
  const res = await call(app, 'PATCH', `/v1/admin/sellers/${SELLER_ID}/commission`, {
    commissionBp: 20000,
  });
  assert.equal(res.status, 400);
  assert.deepEqual(audits, []);
  assert.deepEqual(writes, []);
});

test('only a HEAD_ADMIN_PHONES owner can take head_admin away from another account', async () => {
  const stored = makeApp(['head_admin']);
  const refused = await call(stored.app, 'PUT', `/v1/admin/users/${HEAD_ADMIN_ID}/staff-roles`, {
    staffRoles: ['finance'],
  });
  assert.equal(refused.status, 409);
  assert.equal((refused.json as { code?: string }).code, 'HEAD_ADMIN_PROTECTED');
  assert.deepEqual(stored.audits, []);

  // Changing their other roles while head_admin stays is not a removal.
  assert.equal(
    (
      await call(stored.app, 'PUT', `/v1/admin/users/${HEAD_ADMIN_ID}/staff-roles`, {
        staffRoles: ['head_admin', 'finance'],
      })
    ).status,
    200,
  );

  const owner = makeApp(['head_admin'], { callerPhone: '+919800099999' });
  assert.equal(
    (
      await call(owner.app, 'PUT', `/v1/admin/users/${HEAD_ADMIN_ID}/staff-roles`, {
        staffRoles: ['finance'],
      })
    ).status,
    200,
  );
});

test('with no HEAD_ADMIN_PHONES configured, a head admin can still take head_admin away from another', async () => {
  const { app } = makeApp(['head_admin'], { headAdminPhones: [] });
  const res = await call(app, 'PUT', `/v1/admin/users/${HEAD_ADMIN_ID}/staff-roles`, {
    staffRoles: [],
  });
  assert.equal(res.status, 200);
});

test('the app store review number cannot be made a driver', async () => {
  const { app, audits } = makeApp(['catalogue_ops']);
  const res = await call(app, 'POST', `/v1/admin/users/${REVIEWER_ID}/driver`, { driver: true });
  assert.equal(res.status, 409);
  assert.equal((res.json as { code?: string }).code, 'REVIEWER_ACCOUNT');
  assert.deepEqual(audits, []);

  // Taking the role away stays possible.
  assert.equal(
    (await call(app, 'POST', `/v1/admin/users/${REVIEWER_ID}/driver`, { driver: false })).status,
    200,
  );
});

test('products with options and their suggestions are the catalogue team’s, like Products', async () => {
  for (const role of ['catalogue_ops', 'head_admin'] as const) {
    const { app } = makeApp([role]);
    assert.equal((await call(app, 'GET', '/v1/admin/product-groups')).status, 200, role);
    assert.equal((await call(app, 'GET', '/v1/admin/product-group-suggestions')).status, 200, role);
  }
  for (const role of ['finance', 'moderator', 'support', 'verifier'] as const) {
    const { app } = makeApp([role]);
    assert.equal((await call(app, 'GET', '/v1/admin/product-groups')).status, 403, role);
    assert.equal((await call(app, 'GET', '/v1/admin/product-group-suggestions')).status, 403, role);
    assert.equal(
      (await call(app, 'POST', '/v1/admin/product-group-suggestions/44444444-4444-4444-8444-444444444444/dismiss')).status,
      403,
      role,
    );
  }
});

test('sub-categories are the catalogue team\u2019s to change; finance may read them', async () => {
  for (const role of ['catalogue_ops', 'finance', 'head_admin'] as const) {
    assert.equal((await call(makeApp([role]).app, 'GET', '/v1/admin/subcategories')).status, 200, role);
  }
  for (const role of ['moderator', 'support', 'verifier'] as const) {
    assert.equal((await call(makeApp([role]).app, 'GET', '/v1/admin/subcategories')).status, 403, role);
  }
  for (const role of ['finance', 'moderator', 'support', 'verifier'] as const) {
    const body = { slug: 'opc', categorySlug: 'cement', name: 'OPC' };
    assert.equal((await call(makeApp([role]).app, 'POST', '/v1/admin/subcategories', body)).status, 403, role);
  }
});

test('sub-category suggestions are the catalogue team\u2019s alone', async () => {
  for (const role of ['catalogue_ops', 'head_admin'] as const) {
    assert.equal((await call(makeApp([role]).app, 'GET', '/v1/admin/subcategory-suggestions')).status, 200, role);
  }
  for (const role of ['finance', 'moderator', 'support', 'verifier'] as const) {
    assert.equal((await call(makeApp([role]).app, 'GET', '/v1/admin/subcategory-suggestions')).status, 403, role);
    const body = { ids: ['44444444-4444-4444-8444-444444444444'], decision: 'approve' };
    assert.equal((await call(makeApp([role]).app, 'POST', '/v1/admin/subcategory-suggestions/decide', body)).status, 403, role);
  }
});

test('disabling an account needs a reason, which the audit entry keeps; restoring does not', async () => {
  const { app, entries, writes } = makeApp(['head_admin']);
  const path = `/v1/admin/users/${USER_ID}/disabled`;

  for (const reason of [undefined, '  a ', 'x'.repeat(501), 7]) {
    const refused = await call(app, 'POST', path, { isDisabled: true, reason });
    assert.equal(refused.status, 400);
    assert.equal((refused.json as { code?: string }).code, 'REASON_REQUIRED');
  }
  assert.deepEqual([entries, writes], [[], []]);

  assert.equal(
    (await call(app, 'POST', path, { isDisabled: true, reason: ' Fake listings ' })).status,
    200,
  );
  assert.equal((await call(app, 'POST', path, { isDisabled: false })).status, 200);
  assert.deepEqual(
    entries.map((entry) => [entry.action, entry.detail?.reason]),
    [
      ['user.disabled', 'Fake listings'],
      ['user.restored', undefined],
    ],
  );
});
