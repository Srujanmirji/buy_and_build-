import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../app.js';
import { BlocksRepository } from '../blocks/blocks.repository.js';
import { BlocksService } from '../blocks/blocks.service.js';
import { EstateRepository } from '../estate/listings/listings.repository.js';
import { EstateService } from '../estate/listings/listings.service.js';
import { AgentApplicationsRepository } from '../referral/agent-applications.repository.js';
import { TradesRepository } from '../trades/trades.repository.js';
import { TradesService } from '../trades/trades.service.js';
import { RevealsRepository } from './reveals.repository.js';
import { createRevealsRouter } from './reveals.routes.js';
import { RevealsService } from './reveals.service.js';
import { PremiumRepository } from '../premium/premium.repository.js';
import { PremiumService } from '../premium/premium.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/** What the migration gives every account until an admin changes it. */
const FREE_MONTHLY_REVEALS = 5;

/**
 * "Agents may contact me = off" over the wire: POST /v1/contact-reveals with
 * the real service and storage, so the 403 problem body and the untouched
 * allowance are what a client actually gets.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000170;
  const user = async () =>
    (await pg.query<{ id: string }>(`insert into identity.users (phone) values ($1) returning id`, [`+91${(phone += 1)}`]))
      .rows[0]!.id;
  const owner = await user();
  const estate = new EstateService(new EstateRepository(db as never));
  const listing = await estate.submit(
    {
      title: 'Owner only',
      purpose: 'rent',
      propertyType: 'apartment',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      state: 'Karnataka',
      relationship: 'owner',
      monthlyRentPaise: 15_000_00,
      shareWithAgents: false,
      secondaryPhone: '98450 12345',
    } as never,
    owner,
  );
  const blocks: BlocksService = new BlocksService(new BlocksRepository(db as never), {
    lead: (ref, blockerUserId) => reveals.leadBuyer(blockerUserId, ref),
    listing: (ref) => reveals.ownerOf('listing', ref),
    provider: (ref) => reveals.ownerOf('provider', ref),
    project: (ref) => reveals.ownerOf('project', ref),
    builder: async () => null,
    requirement: async () => null,
    response: async () => null,
    answer: async () => null,
  }, { listing: async () => [], provider: async () => [] });
  const reveals: RevealsService = new RevealsService(
    new RevealsRepository(db as never),
    {
      listing: estate,
      provider: new TradesService(new TradesRepository(db as never)),
      project: { findContactSubject: async () => null, listCodesPostedBy: async () => [] },
    },
    undefined,
    blocks,
    new AgentApplicationsRepository(db as never),
    new PremiumService(new PremiumRepository(db as never)),
  );
  // The bearer token is the user id: sign-in is not what is under test.
  const identity = { requireUser: async (token: string | undefined) => ({ id: token ?? '' }) };
  const server = createApp(
    pino({ level: 'silent' }),
    ...Array<undefined>(9).fill(undefined),
    createRevealsRouter(reveals, identity as never),
  ).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}/v1/contact-reveals`;

  const call = async (userId: string, method: 'GET' | 'POST', body?: unknown) => {
    const response = await fetch(base, {
      method,
      headers: { Authorization: `Bearer ${userId}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const reveal = (userId: string) => call(userId, 'POST', { subjectType: 'listing', subjectCode: listing.listingCode });
  const remaining = async (userId: string) => (await call(userId, 'GET')).body.revealsRemaining;
  const close = async () => {
    server.close();
    await once(server, 'close');
  };
  return { pg, user, reveal, remaining, close };
}

test('a registered agent or builder is refused with 403 OWNER_PREFERS_NO_AGENTS and keeps every reveal', async () => {
  const { pg, user, reveal, remaining, close } = await setup();
  try {
    const applicant = await user();
    await pg.query(
      `insert into identity.agent_applications (user_id, reference_number, agent_type, status) values ($1, $2, $3, $4)`,
      [applicant, `AGT-${applicant.slice(0, 8)}`, 'builder_representative', 'draft'],
    );
    const byRole = await user();
    await pg.query(`update identity.users set role = 'agent' where id = $1`, [byRole]);

    for (const pro of [applicant, byRole]) {
      const refused = await reveal(pro);
      assert.equal(refused.status, 403);
      assert.equal(refused.body.code, 'OWNER_PREFERS_NO_AGENTS');
      assert.equal(refused.body.phone, undefined);
      assert.equal(await remaining(pro), FREE_MONTHLY_REVEALS);
    }
    const { rows } = await pg.query('select 1 from reveals.contact_reveals');
    assert.equal(rows.length, 0);
  } finally {
    await close();
  }
});

test('an ordinary buyer gets the numbers, the second included, and spends one reveal', async () => {
  const { user, reveal, remaining, close } = await setup();
  try {
    const buyer = await user();
    const given = await reveal(buyer);
    assert.equal(given.status, 200);
    assert.equal(given.body.secondaryPhone, '+919845012345');
    assert.equal(typeof given.body.phone, 'string');
    assert.equal(await remaining(buyer), FREE_MONTHLY_REVEALS - 1);
  } finally {
    await close();
  }
});
