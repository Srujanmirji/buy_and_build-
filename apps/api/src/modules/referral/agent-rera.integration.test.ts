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
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { randomBytes } from 'node:crypto';

import { closeAfterEach } from '../../platform/database/test-databases.js';
import { IdentityRepository } from '../identity/identity.repository.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { AgentApplicationsRepository } from './agent-applications.repository.js';
import { createAgentApplicationsRouter } from './agent-applications.routes.js';
import { AgentApplicationsService } from './agent-applications.service.js';

/**
 * An agent's own RERA registration (R3): collected with the application or
 * later by an approved agent, and verified by staff against the state
 * register. Against the real migrations, through the HTTP routes.
 */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');

const PDF = Buffer.from('%PDF-1.4');
const RERA = 'PRM/KA/RERA/1251/310/AG/241205/004';

const track = closeAfterEach();

// PANs are sealed under this; a real deployment sets its own.
process.env.IDENTITY_NUMBER_KEY = randomBytes(32).toString('base64');

async function serve() {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });

  let phone = 9800000300;
  const user = async () =>
    (
      await pg.query<{ id: string }>(
        `insert into identity.users (phone, full_name) values ($1, 'Asha Rao') returning id`,
        [`+91${(phone += 1)}`],
      )
    ).rows[0]!.id;
  const admin = await user();

  const storage = {
    stored: 0,
    async save(_folder: string, bytes: Buffer, contentType: string) {
      return { key: `kyc/${++this.stored}`, contentType, sizeBytes: bytes.length };
    },
    async read() {
      throw new Error('not read in these tests');
    },
    async remove() {},
  };
  let codes = 0;
  const service = new AgentApplicationsService(
    new AgentApplicationsRepository(db as never),
    storage as never,
    undefined,
    () => `BNBTEST${++codes}`,
  );
  // The session cookie is the user id; the admin is the only admin.
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (!token) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in');
      return { id: token };
    },
    requireAdmin: async (token: string | undefined) => {
      if (!token) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in');
      if (token !== admin) throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: token, role: 'admin', staffRoles: ['head_admin'] };
    },
    requireVerifier: async (token: string | undefined) => identity.requireAdmin(token),
  };
  const audits: Record<string, unknown>[] = [];
  // Only the RERA entries: approving an application writes its own.
  const audit = {
    record: async (entry: Record<string, unknown>) =>
      void (String(entry.action).includes('rera') && audits.push(entry)),
  };

  const routers: unknown[] = Array.from({ length: 13 }, () => undefined);
  routers.push(createAgentApplicationsRouter(service, identity as never, audit as never));
  const server = createApp(pino({ level: 'silent' }), ...(routers as [])).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t_close.push(async () => {
    server.close();
    await once(server, 'close');
  });
  const address = server.address();
  assert(address && typeof address === 'object');

  const call = async (method: string, path: string, as?: string, body?: unknown) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/v1/agent-applications${path}`, {
      method,
      headers: {
        ...(as ? { cookie: `${SESSION_COOKIE}=${as}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as Record<string, unknown>) : null };
  };

  const row = async (userId: string) =>
    (
      await pg.query<{
        id: string;
        rera_number: string | null;
        rera_state: string | null;
        rera_verified_at: Date | null;
        rera_verified_by: string | null;
      }>(
        `select id, rera_number, rera_state, rera_verified_at, rera_verified_by
         from identity.agent_applications where user_id = $1`,
        [userId],
      )
    ).rows[0]!;

  /** Draft, PAN scan, submitted with the given RERA (if any). */
  const submitted = async (userId: string, rera?: unknown) => {
    assert.equal((await call('PUT', '/draft', userId, { agentType: 'independent_agent' })).status, 200);
    await service.saveDocument(userId, 'pan', PDF, 'application/pdf', 'pan.pdf');
    const response = await call('POST', '', userId, {
      agentType: 'independent_agent',
      ...(rera === undefined ? {} : { rera }),
      details: { fullName: 'Asha Rao', displayName: 'Asha Rao Realty', primaryCity: 'Dharwad' },
      identity: { aadhaarNumber: '2345 6789 0123', panNumber: 'ABCDE1234F' },
      declarations: { informationAccurate: true, termsAgreed: true },
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response;
  };
  const approved = async (userId: string, rera?: unknown) => {
    await submitted(userId, rera);
    const { id } = await row(userId);
    assert.equal((await call('POST', `/admin/${id}/review`, admin, { decision: 'approved' })).status, 200);
    return id;
  };

  return { pg, db, service, user, admin, audits, call, row, submitted, approved };
}

const t_close: (() => Promise<void>)[] = [];
test.afterEach(async () => {
  for (const close of t_close.splice(0)) await close();
});

test('the number is stored upper-cased and trimmed, with its state, and comes back on /mine', async () => {
  const app = await serve();
  const agent = await app.user();

  await app.submitted(agent, { number: ` ${RERA.toLowerCase()} `, state: ' Karnataka ' });

  const stored = await app.row(agent);
  assert.equal(stored.rera_number, RERA);
  assert.equal(stored.rera_state, 'Karnataka');
  const mine = await app.call('GET', '/mine', agent);
  assert.deepEqual(
    { reraNumber: mine.body?.reraNumber, reraState: mine.body?.reraState, reraVerifiedAt: mine.body?.reraVerifiedAt },
    { reraNumber: RERA, reraState: 'Karnataka', reraVerifiedAt: null },
  );
});

test('RERA is optional: an application without one has none', async () => {
  const app = await serve();
  const agent = await app.user();

  await app.submitted(agent);

  const mine = await app.call('GET', '/mine', agent);
  assert.equal(mine.body?.reraNumber, null);
  assert.equal(mine.body?.reraState, null);
});

test('a number without a state, too long, or with other characters is a 400', async () => {
  const app = await serve();
  const agent = await app.user();
  await app.call('PUT', '/draft', agent, { agentType: 'independent_agent' });

  const cases: [unknown, string][] = [
    [{ number: RERA, state: '' }, 'RERA_STATE_REQUIRED'],
    [{ number: RERA, state: '   ' }, 'RERA_STATE_REQUIRED'],
    [{ number: RERA }, 'RERA_STATE_REQUIRED'],
    [{ number: 'A'.repeat(61), state: 'Karnataka' }, 'INVALID_RERA_NUMBER'],
    [{ number: 'PRM#KA 12', state: 'Karnataka' }, 'INVALID_RERA_NUMBER'],
    [{ number: 42, state: 'Karnataka' }, 'INVALID_RERA_NUMBER'],
    [{ number: RERA, state: 'K'.repeat(61) }, 'INVALID_RERA_STATE'],
    // Postgres cannot store NUL; no control characters in a state name.
    [{ number: RERA, state: 'Goa\u0000' }, 'INVALID_RERA_STATE'],
    [{ number: RERA, state: 'Go\na' }, 'INVALID_RERA_STATE'],
    // Clearing takes an empty number; a missing one is a mistake, not a clear.
    [{}, 'INVALID_RERA_NUMBER'],
    [{ state: 'Goa' }, 'INVALID_RERA_NUMBER'],
    ['PRM/KA', 'INVALID_RERA'],
  ];
  for (const [rera, code] of cases) {
    const response = await app.call('PUT', '/draft', agent, { agentType: 'independent_agent', rera });
    assert.equal(response.status, 400, JSON.stringify(rera));
    assert.equal(response.body?.code, code, JSON.stringify(rera));
  }
  assert.equal((await app.row(agent)).rera_number, null, 'nothing was stored');
});

test('the draft keeps the number, an absent rera leaves it, and an empty number clears it', async () => {
  const app = await serve();
  const agent = await app.user();

  await app.call('PUT', '/draft', agent, { agentType: 'independent_agent', rera: { number: RERA, state: 'Karnataka' } });
  assert.equal((await app.row(agent)).rera_number, RERA);

  await app.call('PUT', '/draft', agent, { agentType: 'agency_owner' });
  assert.equal((await app.row(agent)).rera_number, RERA, 'changing only the agent type keeps it');

  await app.call('PUT', '/draft', agent, { agentType: 'agency_owner', rera: { number: '', state: '' } });
  const cleared = await app.row(agent);
  assert.equal(cleared.rera_number, null);
  assert.equal(cleared.rera_state, null);
});

test('PUT /rera: an approved agent can change it; no application is 404; a draft is 409', async () => {
  const app = await serve();
  const agent = await app.user();
  await app.approved(agent);

  const saved = await app.call('PUT', '/rera', agent, { number: RERA, state: 'Karnataka' });
  assert.equal(saved.status, 200);
  assert.equal(saved.body?.reraNumber, RERA);
  assert.equal(saved.body?.status, 'approved');

  const stranger = await app.user();
  assert.equal((await app.call('PUT', '/rera', stranger, { number: RERA, state: 'Karnataka' })).status, 404);

  const drafting = await app.user();
  await app.call('PUT', '/draft', drafting, { agentType: 'independent_agent' });
  const refused = await app.call('PUT', '/rera', drafting, { number: RERA, state: 'Karnataka' });
  assert.equal(refused.status, 409);
  assert.equal(refused.body?.code, 'NOT_APPROVED');

  assert.equal((await app.call('PUT', '/rera', undefined, { number: RERA, state: 'Karnataka' })).status, 401);
  assert.equal((await app.call('PUT', '/rera', agent, { number: RERA })).status, 400);
  // The body must say which number; an empty object is not a way to clear it.
  for (const body of [{}, { state: 'Goa' }, { number: null, state: 'Goa' }]) {
    const refusedBody = await app.call('PUT', '/rera', agent, body);
    assert.equal(refusedBody.status, 400, JSON.stringify(body));
    assert.equal(refusedBody.body?.code, 'INVALID_RERA_NUMBER');
  }
  assert.equal((await app.row(agent)).rera_number, RERA, 'still the number set above');
});

test('an approved agent still cannot use the draft or submit routes', async () => {
  const app = await serve();
  const agent = await app.user();
  await app.approved(agent);

  const draft = await app.call('PUT', '/draft', agent, {
    agentType: 'independent_agent',
    rera: { number: RERA, state: 'Karnataka' },
  });
  assert.equal(draft.status, 409);
  assert.equal((await app.row(agent)).rera_number, null);
});

test('the same number keeps its verification; a different number clears it', async () => {
  const app = await serve();
  const agent = await app.user();
  const id = await app.approved(agent, { number: RERA, state: 'Karnataka' });
  assert.equal((await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA })).status, 200);

  await app.call('PUT', '/rera', agent, { number: RERA.toLowerCase(), state: 'Karnataka' });
  const same = await app.row(agent);
  assert.ok(same.rera_verified_at instanceof Date, 'the same number, in any case, stays verified');
  assert.equal(same.rera_verified_by, app.admin);

  await app.call('PUT', '/rera', agent, { number: RERA, state: 'Goa' });
  const moved = await app.row(agent);
  assert.equal(moved.rera_verified_at, null, "another state's register was never checked");
  assert.equal(moved.rera_verified_by, null);
  await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA });

  await app.call('PUT', '/rera', agent, { number: `${RERA}9`, state: 'Goa' });
  const changed = await app.row(agent);
  assert.equal(changed.rera_verified_at, null);
  assert.equal(changed.rera_verified_by, null);

  await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: `${RERA}9` });
  await app.call('PUT', '/rera', agent, { number: '', state: '' });
  const cleared = await app.row(agent);
  assert.deepEqual([cleared.rera_number, cleared.rera_verified_at, cleared.rera_verified_by], [null, null, null]);
});

test('admin verify: 409 without a number, audited, unverify clears both, admins only', async () => {
  const app = await serve();
  const agent = await app.user();
  const id = await app.approved(agent);

  const missing = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA });
  assert.equal(missing.status, 409);
  assert.equal(missing.body?.code, 'RERA_NUMBER_MISSING');
  assert.equal(app.audits.length, 0);

  await app.call('PUT', '/rera', agent, { number: RERA, state: 'Karnataka' });
  const verified = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA });
  assert.equal(verified.status, 200);
  assert.equal(verified.body?.reraNumber, RERA);
  assert.equal(typeof verified.body?.reraVerifiedAt, 'string');
  const stored = await app.row(agent);
  assert.equal(stored.rera_verified_by, app.admin);

  const unverified = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: false });
  assert.equal(unverified.status, 200);
  assert.equal(unverified.body?.reraVerifiedAt, null);
  const after = await app.row(agent);
  assert.deepEqual([after.rera_verified_at, after.rera_verified_by], [null, null]);

  assert.deepEqual(
    app.audits.map((entry) => [entry.action, entry.actorUserId, entry.subjectType, entry.detail]),
    [
      ['agent_application.rera_verified', app.admin, 'agent_application', { reraNumber: RERA, reraState: 'Karnataka' }],
      ['agent_application.rera_unverified', app.admin, 'agent_application', { reraNumber: RERA, reraState: 'Karnataka' }],
    ],
  );
  assert.match(String(app.audits[0]!.subjectId), /^BNB-AGENT-/);

  assert.equal((await app.call('POST', `/admin/${id}/rera-verified`, agent, { isVerified: true, reraNumber: RERA })).status, 403);
  assert.equal((await app.call('POST', `/admin/${id}/rera-verified`, undefined, { isVerified: true, reraNumber: RERA })).status, 401);
  assert.equal((await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: 'yes' })).status, 400);
  const unknown = '3f1c1d6e-1111-4a4a-9b9b-000000000001';
  assert.equal((await app.call('POST', `/admin/${unknown}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA })).status, 404);
  assert.equal((await app.call('POST', '/admin/not-a-uuid/rera-verified', app.admin, { isVerified: true, reraNumber: RERA })).status, 404);
  assert.equal(app.audits.length, 2, 'refusals write nothing');
});

test('a RERA certificate uploads on a draft and is refused once approved', async () => {
  const app = await serve();
  const drafting = await app.user();
  await app.call('PUT', '/draft', drafting, { agentType: 'independent_agent' });

  const document = await app.service.saveDocument(drafting, 'rera_certificate', PDF, 'application/pdf', 'rera.pdf');
  assert.equal(document.kind, 'rera_certificate');

  const agent = await app.user();
  await app.approved(agent);
  await assert.rejects(app.service.saveDocument(agent, 'rera_certificate', PDF, 'application/pdf', 'rera.pdf'), {
    code: 'APPLICATION_LOCKED',
  });
});

test('a builder representative can upload an authorization letter; unknown kinds are refused', async () => {
  const app = await serve();
  const builder = await app.user();
  await app.call('PUT', '/draft', builder, { agentType: 'builder_representative' });

  const document = await app.service.saveDocument(
    builder,
    'authorization_letter',
    PDF,
    'application/pdf',
    'letter.pdf',
  );
  assert.equal(document.kind, 'authorization_letter');
  const listed = await app.call('GET', '/documents', builder);
  assert.deepEqual(
    (listed.body as unknown as { kind: string }[]).map((d) => d.kind),
    ['authorization_letter'],
  );

  await assert.rejects(app.service.saveDocument(builder, 'passport', PDF, 'application/pdf', 'x.pdf'), {
    code: 'DOCUMENT_KIND_UNKNOWN',
  });
});

test('the certificate is optional: submitting needs only the PAN scan', async () => {
  const app = await serve();
  const agent = await app.user();

  const response = await app.submitted(agent, { number: RERA, state: 'Karnataka' });
  assert.equal(response.body?.status, 'submitted');
});

test('the database still takes a legacy Aadhaar scan row after the kinds were widened', async () => {
  const app = await serve();
  const agent = await app.user();
  await app.call('PUT', '/draft', agent, { agentType: 'independent_agent' });
  const { id } = await app.row(agent);

  await app.pg.query(
    `insert into identity.agent_application_documents
       (application_id, kind, storage_key, content_type, size_bytes, original_name)
     values ($1, 'aadhaar', 'kyc/old', 'application/pdf', 8, 'aadhaar.pdf')`,
    [id],
  );
  await assert.rejects(
    app.pg.query(
      `insert into identity.agent_application_documents
         (application_id, kind, storage_key, content_type, size_bytes, original_name)
       values ($1, 'selfie', 'kyc/x', 'image/png', 8, 'me.png')`,
      [id],
    ),
  );
});

test('the database refuses a verified registration with no number or no verifier', async () => {
  const app = await serve();
  const agent = await app.user();
  await app.call('PUT', '/draft', agent, { agentType: 'independent_agent' });

  await assert.rejects(
    app.pg.query(`update identity.agent_applications set rera_verified_at = now(), rera_verified_by = $1 where user_id = $2`, [
      app.admin,
      agent,
    ]),
    /agent_applications_rera_verified_check/,
  );
  await assert.rejects(
    app.pg.query(
      `update identity.agent_applications set rera_number = 'ABC', rera_state = 'Goa', rera_verified_at = now() where user_id = $1`,
      [agent],
    ),
    /agent_applications_rera_verified_check/,
  );
  await assert.rejects(
    app.pg.query(`update identity.agent_applications set rera_number = 'ABC' where user_id = $1`, [agent]),
    /agent_applications_rera_state_needed_check/,
  );
  await assert.rejects(
    app.pg.query(`update identity.agent_applications set rera_number = 'abc', rera_state = 'Goa' where user_id = $1`, [agent]),
    /agent_applications_rera_number_check/,
  );
});

test('the admin lists carry the RERA fields', async () => {
  const app = await serve();
  const waiting = await app.user();
  await app.submitted(waiting, { number: RERA, state: 'Karnataka' });
  const agent = await app.user();
  const id = await app.approved(agent, { number: `${RERA}1`, state: 'Goa' });
  await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: `${RERA}1` });

  const queue = (await app.call('GET', '/admin', app.admin)).body as unknown as Record<string, unknown>[];
  assert.deepEqual(
    queue.map((item) => [item.reraNumber, item.reraState, item.reraVerifiedAt]),
    [[RERA, 'Karnataka', null]],
  );
  const list = (await app.call('GET', '/admin/approved', app.admin)).body as unknown as Record<string, unknown>[];
  assert.equal(list[0]?.reraNumber, `${RERA}1`);
  assert.equal(list[0]?.reraState, 'Goa');
  assert.equal(typeof list[0]?.reraVerifiedAt, 'string');
});

test('deleting the account clears the RERA registration with the rest of what identifies the agent', async () => {
  const app = await serve();
  const agent = await app.user();
  const id = await app.approved(agent, { number: RERA, state: 'Karnataka' });
  await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA });

  await new IdentityRepository(app.db as never).eraseAccount(agent, async () => []);

  const after = await app.row(agent);
  assert.deepEqual(
    [after.rera_number, after.rera_state, after.rera_verified_at, after.rera_verified_by],
    [null, null, null, null],
  );
});

test('verifying names the number staff checked: a number changed since is refused, not verified', async () => {
  const app = await serve();
  const agent = await app.user();
  const id = await app.approved(agent, { number: RERA, state: 'Karnataka' });

  // Staff looked up RERA; the agent changed it before they ticked the box.
  await app.call('PUT', '/rera', agent, { number: `${RERA}7`, state: 'Karnataka' });
  const stale = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA });
  assert.equal(stale.status, 409);
  assert.equal(stale.body?.code, 'RERA_NUMBER_CHANGED');
  assert.equal((await app.row(agent)).rera_verified_at, null);
  assert.equal(app.audits.length, 0, 'nothing verified, nothing audited');

  // Verifying needs the number; written as shown, in any case.
  const unnamed = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true });
  assert.equal(unnamed.status, 400);
  const named = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, {
    isVerified: true,
    reraNumber: ` ${RERA.toLowerCase()}7 `,
  });
  assert.equal(named.status, 200);

  // Taking it back needs no number.
  assert.equal((await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: false })).status, 200);
});

test('a RERA certificate shows in the document lists under the contract the clients parse', async () => {
  const { zApplicationDocument } = await import('@buybuild/contracts/schemas');
  const app = await serve();
  const agent = await app.user();
  await app.call('PUT', '/draft', agent, { agentType: 'independent_agent' });
  await app.service.saveDocument(agent, 'rera_certificate', PDF, 'application/pdf', 'rera.pdf');

  const listed = await app.call('GET', '/documents', agent);
  assert.equal(listed.status, 200);
  const parsed = zApplicationDocument.array().safeParse(listed.body);
  assert.ok(parsed.success, JSON.stringify(parsed.error?.issues));
});

test('verifying names the state staff checked too: a state changed since is refused', async () => {
  const app = await serve();
  const agent = await app.user();
  const id = await app.approved(agent, { number: RERA, state: 'Karnataka' });

  // Staff looked RERA up on Karnataka's register; the agent moved it to Goa meanwhile.
  await app.call('PUT', '/rera', agent, { number: RERA, state: 'Goa' });
  const stale = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, {
    isVerified: true,
    reraNumber: RERA,
    reraState: 'Karnataka',
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body?.code, 'RERA_NUMBER_CHANGED');
  assert.equal((await app.row(agent)).rera_verified_at, null);

  const current = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, {
    isVerified: true,
    reraNumber: RERA,
    reraState: ' Goa ',
  });
  assert.equal(current.status, 200);
  assert.equal(current.body?.reraState, 'Goa');
});

test('an admin may still decide their own application and mark its RERA', async () => {
  // The routes pass the reviewer's role on; without it an admin would be held
  // to a verifier's rule and refused here.
  const app = await serve();
  const id = await app.approved(app.admin);

  await app.call('PUT', '/rera', app.admin, { number: RERA, state: 'Karnataka' });
  const verified = await app.call('POST', `/admin/${id}/rera-verified`, app.admin, { isVerified: true, reraNumber: RERA });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
});
