import assert from 'node:assert/strict';
import { once } from 'node:events';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pino from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { closeAfterEach } from '../../platform/database/test-databases.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { ReferralRepository } from './referral.repository.js';
import { createReferralRouter } from './referral.routes.js';
import { ReferralService } from './referral.service.js';

/**
 * Checking a referral code, through the route and against real Postgres: an
 * agent is told a code is their own by the server, which knows who is asking.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const track = closeAfterEach();
const closers: (() => Promise<void>)[] = [];
test.afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

async function serve() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000400;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone) values ($1) returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;
  const agentUser = await user();
  const otherUser = await user();
  await pg.query(
    `insert into referral.agents (code, user_id, agent_name, is_approved) values ('BNBASHA1', $1, 'Asha Rao', true)`,
    [agentUser],
  );

  // The session cookie is the user id.
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (!token) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in');
      return { id: token };
    },
    requireAdmin: async () => {
      throw new Error('not used here');
    },
  };
  const router = createReferralRouter(
    new ReferralService(new ReferralRepository(db as never)),
    identity as never,
  );
  const server = createApp(pino({ level: 'silent' }), undefined, router).listen(0, '127.0.0.1');
  await once(server, 'listening');
  closers.push(async () => {
    server.close();
    await once(server, 'close');
  });
  const address = server.address();
  assert(address && typeof address === 'object');

  const check = async (code: string, as: string) => {
    const response = await fetch(
      `http://127.0.0.1:${address.port}/v1/referral/codes/${encodeURIComponent(code)}`,
      { headers: { cookie: `${SESSION_COOKIE}=${as}` } },
    );
    assert.equal(response.status, 200);
    return (await response.json()) as Record<string, unknown>;
  };

  return { agentUser, check, otherUser };
}

test('an agent checking their own code is told it is theirs, with no name', async () => {
  const { agentUser, check } = await serve();

  assert.deepEqual(await check('BNBASHA1', agentUser), {
    isUsable: false,
    agentName: null,
    reason: 'own_code',
  });
  // However it is typed.
  assert.equal((await check(' bnbasha1 ', agentUser)).reason, 'own_code');
});

test('anyone else checking the same code can use it and sees whose it is', async () => {
  const { check, otherUser } = await serve();

  assert.deepEqual(await check('BNBASHA1', otherUser), {
    isUsable: true,
    agentName: 'Asha Rao',
    reason: null,
  });
});
