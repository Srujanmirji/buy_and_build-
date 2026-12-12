import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { pino } from 'pino';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { EstateRepository } from '../estate/listings/listings.repository.js';
import { createEstateRouter } from '../estate/listings/listings.routes.js';
import { EstateService } from '../estate/listings/listings.service.js';
import { TradesRepository } from '../trades/trades.repository.js';
import { createTradesRouter } from '../trades/trades.routes.js';
import { TradesService } from '../trades/trades.service.js';
import { ServicesRepository } from '../trades/work/services.repository.js';
import { createServicesRouter } from '../trades/work/services.routes.js';
import { ServicesService } from '../trades/work/services.service.js';

/**
 * Contact gating, end to end: an owner's phone number never reaches a stranger.
 *
 * The owner has a known number, and every public endpoint for their listing
 * and their business is called through the real router and real queries. If
 * a serializer or a query ever adds `phone`, the number shows up in a body
 * and this fails. The number is only ever handed out by POST /leads/reveal.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const OWNER_DIGITS = '9811122233';
const NEIGHBOUR_DIGITS = '9822233344';
/** Each listing's second number (V7): private, handed out only with a reveal, like the main one. */
const SECOND_DIGITS = '9833344455';
const NEIGHBOUR_SECOND_DIGITS = '9844455566';
const LISTING_CODE = 'PROP-2026-000777';
const NEIGHBOUR_CODE = 'PROP-2026-000778';
const PROVIDER_CODE = 'SRV-2026-000777';
const PACKAGE_TITLE = 'Tap inspection';
const track = closeAfterEach();

const nobody = {
  async requireUser(): Promise<never> {
    throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
  },
  async requireAdmin(): Promise<never> {
    throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
  },
};

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  const person = async (digits: string, name: string) =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone, full_name) values ($1, $2) returning id`,
        [`+91${digits}`, name],
      )
    ).rows[0]!.id;
  const owner = await person(OWNER_DIGITS, 'Owner Person');
  const neighbour = await person(NEIGHBOUR_DIGITS, 'Neighbour Person');

  const estate = new EstateService(new EstateRepository(db as never));
  // Two alike listings, so "similar" has something to show.
  const publish = async (postedBy: string, code: string, secondaryPhone: string) => {
    const draft = await estate.submit(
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
      postedBy,
    );
    await pg.query(
      `update estate.listings set status = 'published', published_at = now(), listing_code = $2
        where listing_code = $1`,
      [draft.listingCode, code],
    );
  };
  await publish(owner, LISTING_CODE, SECOND_DIGITS);
  await publish(neighbour, NEIGHBOUR_CODE, NEIGHBOUR_SECOND_DIGITS);
  const provider = (
    await pg.query<{ id: string }>(
      `insert into trades.providers
         (listing_code, posted_by_user_id, status, business_name, category, locality, city,
          rating_sum, rating_count, published_at)
       values ($1, $2, 'published', 'Owner Plumbing', 'plumbers', 'Vidyanagar', 'Hubballi', 8, 2, now())
       returning id`,
      [PROVIDER_CODE, owner],
    )
  ).rows[0]!.id;
  // A package saved before packages were checked, with the owner's number in it.
  await pg.query(
    `insert into trades.service_offerings (provider_id, service_id, title, price_paise, unit, inclusions, pincodes)
     values ($1, 'plumbers', $2, 15000, 'visit', $3, '{580021}')`,
    [
      provider,
      `${PACKAGE_TITLE} ${OWNER_DIGITS}`,
      `Call +91 ${OWNER_DIGITS.slice(0, 5)} ${OWNER_DIGITS.slice(5)}`,
    ],
  );

  const app = express();
  app.use('/v1/listings', createEstateRouter(estate, nobody as never));
  app.use(
    '/v1/providers',
    createTradesRouter(new TradesService(new TradesRepository(db as never)), nobody as never),
  );
  const services = new ServicesRepository(db as never);
  app.use(
    '/v1/services',
    createServicesRouter(new ServicesService(services), nobody as never, services, {} as never),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  return { pg, port, close: () => server.close() };
}

/** Each public endpoint, and the page it must show, so an empty answer cannot pass. */
const PUBLIC_ENDPOINTS = [
  [`/v1/listings/search?city=Hubballi`, LISTING_CODE],
  [`/v1/listings/public/${LISTING_CODE}`, LISTING_CODE],
  [`/v1/listings/public/${LISTING_CODE}/similar`, NEIGHBOUR_CODE],
  [`/v1/providers/search?city=Hubballi`, PROVIDER_CODE],
  [`/v1/providers/${PROVIDER_CODE}`, PROVIDER_CODE],
  [`/v1/services/offerings?providerCode=${PROVIDER_CODE}`, PACKAGE_TITLE],
  [`/v1/services/offerings?serviceId=plumbers`, PACKAGE_TITLE],
] as const;

test('no public listing or business endpoint carries the owner’s phone number', async (t) => {
  const { port, close } = await setup();
  t.after(close);

  for (const [path, shows] of PUBLIC_ENDPOINTS) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    const body = await response.text();

    assert.equal(
      response.status,
      200,
      `${path} answered ${response.status}: ${body.slice(0, 200)}`,
    );
    assert.ok(body.includes(shows), `${path} does not show ${shows}, so it proves nothing`);
    // Digits only, so "+91 98111 22233" and "98111-22233" are caught too.
    const digits = body.replace(/\D/g, '');
    for (const phone of [OWNER_DIGITS, NEIGHBOUR_DIGITS, SECOND_DIGITS, NEIGHBOUR_SECOND_DIGITS]) {
      assert.ok(!digits.includes(phone), `${path} leaked an owner's phone number`);
    }
  }
});

test('the test notices a leak: the seeded number is in the database it reads', async () => {
  const { pg, close } = await setup();
  try {
    const { rows } = await pg.query<{ phone: string }>(
      `select u.phone from estate.listings l join identity.users u on u.id = l.posted_by_user_id
        where l.listing_code = $1`,
      [LISTING_CODE],
    );
    assert.equal(rows[0]?.phone, `+91${OWNER_DIGITS}`);
    const second = await pg.query<{ code: string; secondary_phone: string }>(
      `select listing_code as code, secondary_phone from estate.listings order by listing_code`,
    );
    assert.deepEqual(
      second.rows.map((row) => [row.code, row.secondary_phone]),
      [
        [LISTING_CODE, `+91${SECOND_DIGITS}`],
        [NEIGHBOUR_CODE, `+91${NEIGHBOUR_SECOND_DIGITS}`],
      ],
    );
  } finally {
    close();
  }
});
