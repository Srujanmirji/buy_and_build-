import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { zCompleteOnboardingRequest } from '@buybuild/contracts/schemas';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express, { type ErrorRequestHandler } from 'express';

import { IdentityRepository } from './identity.repository.js';
import { createIdentityRouter } from './identity.routes.js';
import { hashSessionToken, IdentityService } from './identity.service.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';

/**
 * The basic details asked after the first sign-in — name, email, address —
 * against real migrations. No goal, no categories.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const track = closeAfterEach();

async function setup() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const { rows } = await pg.query<{ id: string }>(
    `insert into identity.users (phone) values ('+919800000091') returning id`,
  );
  return { pg, repository: new IdentityRepository(db as never), userId: rows[0]!.id };
}

/** The real routes over the real database, called as the signed-in person. */
async function signedIn(t: TestContext) {
  const { pg, repository, userId } = await setup();
  await pg.query(
    `insert into identity.users (phone, email) values ('+919800000092', 'taken@example.com')`,
  );
  await repository.createSession({
    expiresAt: new Date(Date.now() + 60_000),
    tokenHash: hashSessionToken('token'),
    userId,
  });
  const onError: ErrorRequestHandler = (error, _request, response, _next) => {
    response.status(error.statusCode ?? 500).json({ code: error.code });
  };
  const server = express()
    .use(express.json())
    .use(createIdentityRouter(new IdentityService(repository, async () => '+919800000091')))
    .use(onError)
    .listen(0);
  t.after(() => server.close());
  return async (method: string, path: string, body?: object) => {
    const response = await fetch(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`,
      {
        method,
        headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
      },
    );
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
}

const DETAILS = { fullName: 'Ravi Kumar', city: 'Dharwad', pincode: '580029' };

test('name, pincode and city are enough; the goal and categories are not asked', () => {
  const parsed = zCompleteOnboardingRequest.safeParse({
    fullName: 'Ravi Kumar',
    city: 'Dharwad',
    pincode: '580029',
  });

  assert.equal(parsed.success, true);
});

test('the basic details are saved, with the address, and nothing invented', async () => {
  const { repository, userId } = await setup();
  const input = zCompleteOnboardingRequest.parse({
    fullName: 'Ravi Kumar',
    email: 'Ravi@Example.com',
    city: 'Dharwad',
    pincode: '580029',
    addressLine: '  12, 3rd Cross, Vidyanagar ',
  });

  const user = await repository.completeOnboarding(userId, input);
  const profile = await repository.findProfile(userId);

  assert.equal(user.isOnboarded, true);
  assert.equal(profile?.addressLine, '12, 3rd Cross, Vidyanagar');
  assert.equal(profile?.email, 'ravi@example.com');
  assert.equal(profile?.buyerRole, null, 'nobody was asked, so nobody is a "home builder"');
});

test('the address can be added or corrected later from the profile', async () => {
  const { repository, userId } = await setup();

  const profile = await repository.updateProfile(userId, { addressLine: 'Plot 4, Gokul Road' });

  assert.equal(profile?.addressLine, 'Plot 4, Gokul Road');
});

test('the address typed on About you is saved, and can be changed and cleared', async (t) => {
  const call = await signedIn(t);
  const savedAddress = async () => (await call('GET', '/me')).body.addressLine;

  const done = await call('POST', '/onboarding', { ...DETAILS, addressLine: '12, 3rd Cross' });
  assert.equal(done.status, 200);
  assert.equal(await savedAddress(), '12, 3rd Cross');

  const changed = await call('PATCH', '/me', { addressLine: ' Plot 4, Gokul Road ' });
  assert.equal(changed.status, 200);
  assert.equal(await savedAddress(), 'Plot 4, Gokul Road');

  await call('PATCH', '/me', { city: 'Hubballi' });
  assert.equal(await savedAddress(), 'Plot 4, Gokul Road', 'a field not sent is left alone');

  assert.equal((await call('PATCH', '/me', { addressLine: '' })).status, 200);
  assert.equal(await savedAddress(), null);
});

test('an email another account has is refused as EMAIL_TAKEN, and nothing is saved', async (t) => {
  const call = await signedIn(t);
  const email = 'Taken@Example.com';
  const refused = { status: 409, body: { code: 'EMAIL_TAKEN' } };

  assert.deepEqual(await call('POST', '/onboarding', { ...DETAILS, email }), refused);
  assert.deepEqual(await call('PATCH', '/me', { email }), refused);

  const { body } = await call('GET', '/me');
  assert.equal(body.email, null);
  assert.equal(body.isOnboarded, false);
});
