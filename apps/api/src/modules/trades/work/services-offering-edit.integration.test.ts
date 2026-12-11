import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../../app.js';
import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { NotificationsRepository } from '../../notifications/notifications.repository.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { createServicesRouter } from './services.routes.js';
import { ServicesRepository } from './services.repository.js';
import { ServicesService } from './services.service.js';

/** S3: an owner edits a package in place, so a price change keeps the same link. */
const migrationsFolder = fileURLToPath(new URL('../../../../db/migrations', import.meta.url));
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [customer, owner, stranger] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone) values ('+919800009301'),('+919800009302'),('+919800009303') returning id`,
    )
  ).rows.map((r) => r.id) as [string, string, string];
  const insertProvider = async (code: string, userId: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status)
         values ($1,$2,'Local repairs','plumbers','Hubballi','Vidyanagar','published') returning id`,
        [code, userId],
      )
    ).rows[0]!.id;
  const provider = await insertProvider('SRV-EDIT', owner);
  const strangerProvider = await insertProvider('SRV-OTHER', stranger);
  const repository = new ServicesRepository(db as never);
  const service = new ServicesService(
    repository,
    new NotificationsService(new NotificationsRepository()),
  );
  const offering = (
    await service.offering(owner, {
      providerId: provider,
      serviceId: 'plumbers',
      title: 'Tap inspection',
      pricePaise: 15000,
      unit: 'visit',
      inclusions: 'Inspect and diagnose the tap',
      pincodes: ['580021'],
    })
  ).id;
  const row = async () =>
    (
      await pg.query<{
        provider_id: string;
        service_id: string;
        title: string;
        price_paise: number;
        unit: string;
        inclusions: string;
        pincodes: string[];
      }>(`select * from trades.service_offerings where id = $1`, [offering])
    ).rows[0]!;
  const setStatus = (status: string) =>
    pg.query(`update trades.providers set status = $2 where id = $1`, [provider, status]);
  return {
    pg,
    repository,
    service,
    customer,
    owner,
    stranger,
    provider,
    strangerProvider,
    offering,
    row,
    setStatus,
  };
}

test('PUT /v1/services/offerings/:id edits a package for its owner', async () => {
  const x = await setup();
  const identity = {
    requireUser: async (token: string | undefined) => ({ id: token ?? 'nobody', role: 'buyer' }),
    requireAdmin: async () => {
      throw new Error('not an admin route');
    },
  };
  const server = createApp(
    pino({ level: 'silent' }),
    undefined, // identity
    undefined, // referral
    undefined, // estate
    undefined, // orders
    undefined, // geo
    undefined, // trades
    undefined, // observability
    undefined, // admin
    undefined, // premium
    undefined, // reveals
    undefined, // seller
    undefined, // support
    undefined, // delivery
    undefined, // agent applications
    createServicesRouter(x.service, identity as never, x.repository, undefined as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const put = (id: string, user: string, body: unknown) =>
    fetch(`http://127.0.0.1:${address.port}/v1/services/offerings/${id}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${user}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    const ok = await put(x.offering, x.owner, { pricePaise: 18000 });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { id: x.offering });
    assert.equal((await x.row()).price_paise, 18000);

    assert.equal((await put(x.offering, x.stranger, { pricePaise: 1 })).status, 404);
    assert.equal((await put(x.offering, x.owner, { pricePaise: 0 })).status, 400);
    assert.equal((await put(x.offering, x.owner, { pricePaise: 150.5 })).status, 400);
    assert.equal((await put(x.offering, x.owner, {})).status, 400);
    assert.equal((await x.row()).price_paise, 18000);
  } finally {
    server.close();
  }
});

test('a booked job keeps the price and scope it was booked at', async () => {
  const x = await setup();
  const slot = await x.service.slot(x.owner, x.offering, {
    startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    endsAt: new Date(Date.now() + 90_000_000).toISOString(),
    capacity: 1,
  });
  await x.service.book(x.customer, {
    offeringId: x.offering,
    slotId: slot.id,
    quantity: 1,
    pincode: '580021',
    address: 'House 12, Vidyanagar',
    idempotencyKey: crypto.randomUUID(),
  });

  await x.service.updateOffering(x.owner, x.offering, {
    pricePaise: 25000,
    inclusions: 'Inspect, diagnose and replace the washer',
  });

  const [job] = (await x.service.workspace(x.customer)).jobs;
  assert.equal(job!.pricePaise, 15000);
  assert.equal((await x.row()).price_paise, 25000);
});

test('a booking made at a price that has since changed is refused, and books nothing', async () => {
  const x = await setup();
  const slot = await x.service.slot(x.owner, x.offering, {
    startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    endsAt: new Date(Date.now() + 90_000_000).toISOString(),
    capacity: 1,
  });
  const booking = {
    offeringId: x.offering,
    slotId: slot.id,
    quantity: 2,
    pincode: '580021',
    address: 'House 12, Vidyanagar',
  };
  await x.service.updateOffering(x.owner, x.offering, { pricePaise: 25000 });

  await assert.rejects(
    x.service.book(x.customer, {
      ...booking,
      expectedPricePaise: 15000,
      idempotencyKey: crypto.randomUUID(),
    }),
    { code: 'PRICE_CHANGED', statusCode: 409 },
  );
  assert.deepEqual((await x.service.workspace(x.customer)).jobs, []);

  await x.service.book(x.customer, {
    ...booking,
    expectedPricePaise: 25000,
    idempotencyKey: crypto.randomUUID(),
  });
  const [job] = (await x.service.workspace(x.customer)).jobs;
  assert.equal(job!.pricePaise, 50000);
});

test('only the owner can edit, and only the fields sent change', async () => {
  const x = await setup();
  await assert.rejects(x.service.updateOffering(x.stranger, x.offering, { title: 'Mine now' }), {
    code: 'SERVICE_NOT_FOUND',
  });
  await assert.rejects(
    x.service.updateOffering(x.owner, crypto.randomUUID(), { title: 'Nothing here' }),
    { code: 'SERVICE_NOT_FOUND' },
  );

  await x.service.updateOffering(x.owner, x.offering, {
    title: 'Tap and valve check',
    pincodes: ['580021', '580020'],
  });
  const row = await x.row();
  assert.equal(row.title, 'Tap and valve check');
  assert.deepEqual(row.pincodes, ['580021', '580020']);
  assert.equal(row.unit, 'visit');
  assert.equal(row.price_paise, 15000);
});

test('the business and the service can’t be changed by sending them', async () => {
  const x = await setup();
  await x.service.updateOffering(x.owner, x.offering, {
    title: 'Tap inspection plus',
    providerId: x.strangerProvider,
    serviceId: 'electricians',
  } as never);
  const row = await x.row();
  assert.equal(row.provider_id, x.provider);
  assert.equal(row.service_id, 'plumbers');
  assert.equal(row.title, 'Tap inspection plus');
});

test('an owner can fix prices while the business is paused or under review, not once unlisted', async () => {
  const x = await setup();
  for (const status of ['unavailable', 'paused', 'pending_review']) {
    await x.setStatus(status);
    await x.service.updateOffering(x.owner, x.offering, { pricePaise: 16000 });
    await x.service.setActive(x.owner, x.offering, false);
    await x.service.setActive(x.owner, x.offering, true);
  }
  await x.setStatus('archived');
  await assert.rejects(x.service.updateOffering(x.owner, x.offering, { pricePaise: 17000 }), {
    code: 'SERVICE_NOT_FOUND',
  });
  await assert.rejects(x.service.setActive(x.owner, x.offering, false), {
    code: 'SERVICE_NOT_FOUND',
  });
  assert.equal((await x.row()).price_paise, 16000);
});

test('a package edited while the business is paused stays out of search', async () => {
  const x = await setup();
  await x.setStatus('paused');
  await x.service.updateOffering(x.owner, x.offering, { title: 'Tap inspection, now cheaper' });
  assert.deepEqual(await x.service.offerings('SRV-EDIT'), []);
});

test('a phone number in the title, unit or inclusions is refused and not saved', async () => {
  const x = await setup();
  for (const field of ['title', 'unit', 'inclusions'] as const) {
    await assert.rejects(
      x.service.updateOffering(x.owner, x.offering, { [field]: 'WhatsApp 98450 12345' }),
      { code: 'CONTACT_DETAILS_IN_LISTING' },
      field,
    );
  }
  const row = await x.row();
  assert.equal(row.title, 'Tap inspection');
  assert.equal(row.unit, 'visit');
  assert.equal(row.inclusions, 'Inspect and diagnose the tap');
});

test('an edit with nothing in it is refused', async () => {
  const x = await setup();
  await assert.rejects(x.service.updateOffering(x.owner, x.offering, {}), {
    code: 'INVALID_REQUEST_BODY',
  });
});
