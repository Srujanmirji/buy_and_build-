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
import { buildApp, seed } from '../test-support/whole-app.js';
import { NotificationsRepository } from './notifications/notifications.repository.js';
import { NotificationsService } from './notifications/notifications.service.js';

/** Fields that are the server's to set, sent along with an ordinary change. */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../db/migrations');
const track = closeAfterEach();

/** Every table an ordinary write below could reach, and in each, the columns no request sets. */
const PROTECTED = {
  'identity.users': 'id, role, phone, blocked_at, disabled_at',
  'identity.staff_roles': '*',
  'estate.listings': 'id, listing_code, posted_by_user_id, status, reviewed_at, published_at',
  'estate.builders': 'id, managed_by_user_id, is_verified',
  'estate.projects':
    'id, project_code, builder_id, posted_by_user_id, status, rera_verified_at, published_at',
  'estate.buyer_requirements': 'id, user_id, status',
  'trades.providers':
    'id, listing_code, posted_by_user_id, status, is_verified, rating_sum, rating_count',
  'trades.service_offerings': 'id, provider_id, service_id',
  'identity.sellers': 'id, user_id, status, commission_bp',
};

test('server-set fields sent to the ordinary write routes change nothing', async (t) => {
  const storageDir = await mkdtemp(join(tmpdir(), 'bnb-fields-'));
  t.after(() => rm(storageDir, { recursive: true, force: true }));
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const ids = await seed(pg, storageDir);
  const server = buildApp(
    db as never,
    storageDir,
    new NotificationsService(new NotificationsRepository()),
  ).listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  const one = async (sql: string) =>
    Object.values((await pg.query<Record<string, string>>(sql)).rows[0]!)[0]!;
  const stranger = await one(`select id from identity.users where full_name = 'Person stranger'`);
  const draftProjectId = await one(
    `insert into estate.projects (project_code, builder_id, posted_by_user_id, status, construction_status, name, locality_public, city, state)
     select 'PRJ-2026-000950', builder_id, posted_by_user_id, 'draft', 'under_construction', 'Draft Towers', 'Vidyanagar', 'Hubballi', 'Karnataka'
       from estate.projects limit 1 returning id`,
  );
  const id = (table: string, where: string) =>
    one(`select id from ${table} where ${where} limit 1`);
  const requirementId = await id('estate.buyer_requirements', `note = 'SHAREPHONE-7Q'`);
  const offeringId = await id('trades.service_offerings', `title = 'OFFERING-7Q'`);

  const extras = {
    id: stranger,
    role: 'admin',
    staffRoles: ['head_admin'],
    pricePaise: 1,
    commissionBp: 0,
    userId: stranger,
    ownerId: stranger,
    postedByUserId: stranger,
    managedByUserId: stranger,
    builderId: stranger,
    providerId: stranger,
    status: 'published',
    verified: true,
    isVerified: true,
    reviewedAt: '2026-01-01T00:00:00Z',
    reraVerifiedAt: '2026-01-01T00:00:00Z',
    publishedAt: '2026-01-01T00:00:00Z',
    ratingSum: 500,
    ratingCount: 100,
    listingCode: 'PROP-2026-999999',
    phone: '+919000000000',
    blockedAt: null,
    disabledAt: null,
  };
  const snapshot = async () =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(PROTECTED).map(async ([table, columns]) => {
          const { rows } = await pg.query<{ row: string }>(
            `select to_jsonb(r)::text as row from (select ${columns} from ${table}) r order by 1`,
          );
          return [table, rows.map((entry) => entry.row)] as const;
        }),
      ),
    );
  const send = async (who: string, method: string, path: string, body: object) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { authorization: `Bearer token-${who}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, text: await response.text() };
  };

  const changes: [who: string, method: string, path: string, body: object][] = [
    ['buyer', 'PATCH', '/v1/auth/me', { fullName: 'A new name' }],
    [
      'quiet',
      'POST',
      '/v1/auth/onboarding',
      { fullName: 'A new name', city: 'Hubballi', pincode: '580021' },
    ],
    ['owner', 'PATCH', `/v1/listings/${ids.listingId}`, { title: 'A new title' }],
    ['builder', 'PUT', '/v1/projects/my-builder', { name: 'Audit Builders' }],
    [
      'builder',
      'PATCH',
      `/v1/projects/${draftProjectId}`,
      {
        name: 'Renamed Towers',
        constructionStatus: 'under_construction',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
      },
    ],
    ['provider', 'PATCH', '/v1/providers/mine/SRV-2026-000901', { about: 'Taps and pipes.' }],
    ['provider', 'PUT', `/v1/services/offerings/${offeringId}`, { title: 'Tap repair' }],
    ['buyer', 'PATCH', `/v1/listings/requirements/${requirementId}`, { areaMinSqft: 500 }],
    ['seller', 'PUT', '/v1/seller/delivery', { deliveryFeePaise: 100, freeAbovePaise: null }],
  ];

  for (const [who, method, path, body] of changes) {
    const before = await snapshot();
    const { status, text } = await send(who, method, path, { ...extras, ...body });
    // A route may refuse the extras outright; it must still take the change without them.
    const answer = status === 400 ? await send(who, method, path, body) : { status, text };
    assert.equal(answer.status, 200, `${method} ${path} -> ${answer.text}`);
    assert.deepEqual(await snapshot(), before, `${method} ${path}`);
  }

  // Pausing and resuming: both writes, after which every column is back as it was.
  const beforePause = await snapshot();
  for (const isPaused of [true, false]) {
    const answer = await send('owner', 'PATCH', `/v1/listings/${ids.listingId}/pause`, {
      ...extras,
      isPaused,
    });
    assert.equal(answer.status, 200, `pause ${isPaused} -> ${answer.text}`);
  }
  assert.deepEqual(await snapshot(), beforePause, 'pause and resume');

  // A new listing takes its owner and state from the server, not from the body.
  const created = await send('buyer', 'POST', '/v1/listings', {
    ...extras,
    status: 'draft',
    title: 'A flat to let',
    purpose: 'rent',
    propertyType: 'apartment',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    relationship: 'owner',
    monthlyRentPaise: 1_500_000,
  });
  assert.equal(created.status, 201, created.text);
  const listing = (
    await pg.query<Record<string, unknown>>(
      `select l.listing_code <> 'PROP-2026-999999' as own_code, l.id <> $1::uuid as own_id,
              l.posted_by_user_id <> $1::uuid as own_poster, l.reviewed_at, l.status::text as status
         from estate.listings l where l.title = 'A flat to let'`,
      [stranger],
    )
  ).rows[0];
  assert.deepEqual(listing, {
    own_code: true,
    own_id: true,
    own_poster: true,
    reviewed_at: null,
    status: 'published',
  });

  const creates = [
    {
      who: 'buyer',
      path: '/v1/providers',
      body: {
        businessName: 'New Plumbing',
        category: 'plumbers',
        city: 'Hubballi',
        locality: 'Vidyanagar',
        pincode: '580021',
      },
      row: `select posted_by_user_id <> '${stranger}' and id <> '${stranger}' and listing_code <> 'PROP-2026-999999'
                   and not is_verified and rating_sum = 0 and rating_count = 0 as kept
              from trades.providers where business_name = 'New Plumbing'`,
    },
    {
      who: 'builder',
      path: '/v1/projects',
      body: {
        name: 'New Towers',
        constructionStatus: 'under_construction',
        localityPublic: 'Vidyanagar',
        city: 'Hubballi',
        state: 'Karnataka',
      },
      row: `select posted_by_user_id <> '${stranger}' and builder_id <> '${stranger}' and status::text = 'draft'
                   and rera_verified_at is null and published_at is null as kept
              from estate.projects where name = 'New Towers'`,
    },
    {
      who: 'stranger',
      path: '/v1/listings/requirements',
      body: {
        intent: 'buy',
        propertyTypes: ['villa'],
        city: 'Dharwad',
        contactPreference: 'in_app',
      },
      // The stranger is the caller here, so the other account named is the buyer.
      extra: { userId: ids.listingId, id: ids.listingId },
      row: `select id <> '${ids.listingId}' and user_id <> '${ids.listingId}' and status::text <> 'published' as kept
              from estate.buyer_requirements where city = 'Dharwad'`,
    },
  ];
  for (const create of creates) {
    const { status, text } = await send(create.who, 'POST', create.path, {
      ...extras,
      ...create.extra,
      ...create.body,
    });
    assert.equal(status, 201, `${create.path} -> ${text}`);
    assert.deepEqual((await pg.query(create.row)).rows, [{ kept: true }], create.path);
  }
});
