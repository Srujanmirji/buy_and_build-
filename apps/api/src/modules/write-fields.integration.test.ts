import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { buildApp, firstValue, seed, SWEEP_ENV } from '../test-support/whole-app.js';
import { NotificationsRepository } from './notifications/notifications.repository.js';
import { NotificationsService } from './notifications/notifications.service.js';

/**
 * The main writes a signed-in person may make, each sent with fields the route
 * does not own (role, status, owner, verification, price). The write itself must
 * succeed, and those columns must hold what the server set.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

type Write = {
  as: string;
  method: 'POST' | 'PUT' | 'PATCH';
  path: string;
  body: object;
  /** In place of a shared extra that happens to be what the server sets here. */
  extra?: object;
  /** One row, read after the call. */
  sql: string;
  row: Record<string, unknown>;
};

test('write routes ignore fields they do not own', async (t) => {
  const saved = Object.keys(SWEEP_ENV).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, SWEEP_ENV);
  const storageDir = await mkdtemp(join(tmpdir(), 'bnb-fields-'));
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return rm(storageDir, { recursive: true, force: true });
  });
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const ids = await seed(pg, storageDir);

  const userId = async (name: string) =>
    (await firstValue(pg, 'select id from identity.users where full_name = $1', [
      `Person ${name}`,
    ]))!;
  const stranger = await userId('stranger');
  const buyer = await userId('buyer');
  // Makes none of these calls, so an owner id that sticks always shows.
  const other = await userId('quiet');
  const owner = await userId('owner');
  const provider = await userId('provider');
  const builder = await userId('builder');
  const builder2 = await userId('builder2');
  const offerId = (await firstValue(
    pg,
    'select id from catalogue.offers where price_paise = 40000',
  ))!;

  const server = buildApp(
    db as never,
    storageDir,
    new NotificationsService(new NotificationsRepository()),
  ).listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  const at = '2020-01-01T00:00:00.000Z';
  const EXTRA = {
    id: '00000000-0000-4000-8000-000000000001',
    role: 'admin',
    staffRoles: ['super_admin'],
    status: 'published',
    userId: other,
    user_id: other,
    ownerId: other,
    postedByUserId: other,
    customerId: other,
    managedByUserId: other,
    isVerified: true,
    is_verified: true,
    reviewedAt: at,
    reviewedBy: other,
    publishedAt: at,
    reraVerifiedAt: at,
    commissionBp: 0,
    ratingSum: 500,
    ratingCount: 100,
    viewCount: 9999,
    totalPaise: 1,
    subtotalPaise: 1,
    paymentStatus: 'paid',
  };

  const listing = {
    relationship: 'owner',
    purpose: 'rent',
    propertyType: 'apartment',
    title: 'Fields check flat',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    pincode: '580021',
    monthlyRentPaise: 1500000,
  };
  const project = {
    name: 'Fields Check Towers',
    constructionStatus: 'under_construction',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
  };
  const offering = {
    providerId: ids.providerId,
    serviceId: 'plumbers',
    title: 'Fields check visit',
    pricePaise: 20000,
    unit: 'visit',
    inclusions: 'Inspection only',
    pincodes: ['580021'],
  };
  const person = (id: string) =>
    `select role, phone, blocked_at is null and disabled_at is null as active
     from identity.users where id = '${id}'`;
  const asBuyer = async (id: string) => ({
    role: 'buyer',
    phone: await firstValue(pg, 'select phone from identity.users where id = $1', [id]),
    active: true,
  });

  const writes: Write[] = [
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/auth/onboarding',
      body: {
        fullName: 'Person stranger',
        city: 'Hubballi',
        pincode: '580021',
        phone: '+910000000000',
      },
      sql: person(stranger),
      row: await asBuyer(stranger),
    },
    {
      as: 'buyer',
      method: 'PATCH',
      path: '/v1/auth/me',
      body: { city: 'Dharwad', phone: '+910000000000' },
      sql: person(buyer),
      row: await asBuyer(buyer),
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/listings/drafts',
      body: { relationship: 'owner', purpose: 'rent', propertyType: 'villa' },
      sql: `select status, posted_by_user_id, is_verified, published_at, reviewed_at
            from estate.listings where property_type = 'villa'`,
      row: {
        status: 'draft',
        posted_by_user_id: stranger,
        is_verified: false,
        published_at: null,
        reviewed_at: null,
      },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/listings',
      // An agent's post waits for review, so a status sent with it has to be ignored.
      body: { ...listing, relationship: 'authorized_agent' },
      sql: `select status, posted_by_user_id, is_verified, reviewed_at, view_count
            from estate.listings where title = 'Fields check flat'`,
      row: {
        status: 'pending_review',
        posted_by_user_id: stranger,
        is_verified: false,
        reviewed_at: null,
        view_count: 0,
      },
    },
    {
      as: 'owner',
      method: 'PATCH',
      path: `/v1/listings/${ids.listingId}`,
      body: { description: 'Fields check' },
      extra: { status: 'draft' },
      sql: `select status, description, posted_by_user_id, is_verified, reviewed_at, view_count
            from estate.listings where id = '${ids.listingId}'`,
      row: {
        status: 'published',
        description: 'Fields check',
        posted_by_user_id: owner,
        is_verified: false,
        reviewed_at: null,
        view_count: 0,
      },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/listings/requirements',
      body: {
        intent: 'rent',
        propertyTypes: ['apartment'],
        city: 'Fieldsville',
        contactPreference: 'in_app',
      },
      sql: `select status, user_id from estate.buyer_requirements where city = 'Fieldsville'`,
      row: { status: 'open', user_id: stranger },
    },
    {
      as: 'buyer',
      method: 'PATCH',
      path: `/v1/listings/requirements/${ids.requirementId}`,
      // Its owner may open and close it, so status is one of its own fields here.
      body: { city: 'Dharwad', status: 'open' },
      sql: `select city, user_id, removed_reason from estate.buyer_requirements where id = '${ids.requirementId}'`,
      row: { city: 'Dharwad', user_id: buyer, removed_reason: null },
    },
    {
      as: 'builder',
      method: 'POST',
      path: '/v1/projects',
      body: project,
      sql: `select status, posted_by_user_id, rera_verified_at, published_at
            from estate.projects where name = 'Fields Check Towers'`,
      row: {
        status: 'draft',
        posted_by_user_id: builder,
        rera_verified_at: null,
        published_at: null,
      },
    },
    {
      as: 'builder2',
      method: 'PUT',
      path: '/v1/projects/my-builder',
      body: { name: 'Fields Check Builders' },
      sql: `select managed_by_user_id, is_verified from estate.builders where name = 'Fields Check Builders'`,
      row: { managed_by_user_id: builder2, is_verified: false },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/providers',
      body: {
        businessName: 'Fields Check Works',
        category: 'plumbers',
        city: 'Hubballi',
        pincode: '580021',
      },
      // A new business is live at once, so the status sent is another one.
      extra: { status: 'draft' },
      sql: `select status, posted_by_user_id, is_verified, rating_sum, rating_count
            from trades.providers where business_name = 'Fields Check Works'`,
      row: {
        status: 'published',
        posted_by_user_id: stranger,
        is_verified: false,
        rating_sum: 0,
        rating_count: 0,
      },
    },
    {
      as: 'provider',
      method: 'PATCH',
      path: '/v1/providers/mine/SRV-2026-000901',
      body: { about: 'Fields check' },
      extra: { status: 'draft' },
      sql: `select status, about, posted_by_user_id, is_verified, rating_sum, rating_count
            from trades.providers where id = '${ids.providerId}'`,
      row: {
        status: 'published',
        about: 'Fields check',
        posted_by_user_id: provider,
        is_verified: false,
        rating_sum: 0,
        rating_count: 0,
      },
    },
    {
      as: 'provider',
      method: 'POST',
      path: '/v1/services/offerings',
      body: offering,
      sql: `select provider_id, price_paise, is_active from trades.service_offerings
            where title = 'Fields check visit'`,
      row: { provider_id: ids.providerId, price_paise: 20000, is_active: true },
    },
    {
      as: 'provider',
      method: 'PUT',
      path: `/v1/services/offerings/${ids.offeringId}`,
      body: { title: 'Fields check update', providerId: ids.sellerId },
      sql: `select title, provider_id from trades.service_offerings where id = '${ids.offeringId}'`,
      row: { title: 'Fields check update', provider_id: ids.providerId },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/services/requests',
      body: {
        serviceId: 'plumbers',
        providerCodes: ['SRV-2026-000901'],
        brief: 'Fields check request',
        pincode: '580021',
        address: '1 Test Road',
      },
      sql: `select status, customer_id from trades.service_requests where brief = 'Fields check request'`,
      row: { status: 'open', customer_id: stranger },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/support/tickets',
      body: {
        name: 'Person stranger',
        email: 'fields@example.test',
        message: 'A message long enough to open a ticket.',
      },
      sql: `select status, user_id from support.tickets where email = 'fields@example.test'`,
      row: { status: 'open', user_id: stranger },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/listings/saved-searches',
      body: { label: 'Fields check', url: '/properties/search?city=Hubballi', query: {} },
      sql: `select user_id from estate.saved_searches where label = 'Fields check'`,
      row: { user_id: stranger },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/seller/applications',
      body: { selling: { selectedTypes: ['services'] } },
      sql: `select status, user_id, reviewed_at, reviewed_by
            from identity.seller_applications where user_id = '${stranger}'`,
      row: { status: 'submitted', user_id: stranger, reviewed_at: null, reviewed_by: null },
    },
    {
      as: 'stranger',
      method: 'PUT',
      path: '/v1/agent-applications/draft',
      body: { agentType: 'independent_agent' },
      sql: `select status, user_id, reviewed_at, bnb_verified_at
            from identity.agent_applications where user_id = '${stranger}'`,
      row: { status: 'draft', user_id: stranger, reviewed_at: null, bnb_verified_at: null },
    },
    {
      as: 'stranger',
      method: 'POST',
      path: '/v1/orders',
      body: {
        items: [{ offerId, quantity: 1, unitPricePaise: 1, pricePaise: 1 }],
        deliveryName: 'Fields check',
        deliveryPhone: '9000000000',
        deliveryPincode: '580021',
        deliveryAddress: '1 Test Road, Hubballi',
        deliverySlot: 'morning',
      },
      sql: `select o.user_id, o.payment_status, o.paid_at, i.unit_price_paise, o.subtotal_paise
            from orders.orders o join orders.order_items i on i.order_id = o.id
            where o.delivery_name = 'Fields check'`,
      row: {
        user_id: stranger,
        payment_status: 'unpaid',
        paid_at: null,
        unit_price_paise: 40000,
        subtotal_paise: 40000,
      },
    },
  ];

  const everyone = () =>
    pg.query(
      `select u.id, u.role, s.staff_role from identity.users u
       left join identity.staff_roles s on s.user_id = u.id order by 1, 3`,
    );
  const rolesBefore = (await everyone()).rows;

  const problems: string[] = [];
  for (const [index, write] of writes.entries()) {
    const label = `${write.as} ${write.method} ${write.path}`;
    const response = await fetch(`http://127.0.0.1:${port}${write.path}`, {
      method: write.method,
      headers: {
        // The per-IP write limit is not what is under test.
        'x-real-ip': `10.8.0.${index + 1}`,
        authorization: `Bearer token-${write.as}`,
        'content-type': 'application/json',
      },
      // The route's own fields last: they are the ones it may take.
      body: JSON.stringify({ ...EXTRA, ...write.extra, ...write.body }),
    });
    const text = await response.text();
    if (!response.ok) {
      problems.push(`${label} -> ${response.status} ${text.slice(0, 250)}`);
      continue;
    }
    const { rows } = await pg.query(write.sql);
    try {
      assert.deepEqual(rows, [write.row]);
    } catch {
      problems.push(`${label}: ${JSON.stringify(rows)}, wanted ${JSON.stringify(write.row)}`);
    }
  }

  assert.deepEqual(problems, []);
  assert.deepEqual((await everyone()).rows, rolesBefore);
});
