import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import express from 'express';
import { pino } from 'pino';

import { randomBytes } from 'node:crypto';

import { closeAfterEach } from '../../../platform/database/test-databases.js';
import { createErrorHandler } from '../../../platform/http/error.middleware.js';
import { UnauthorizedError } from '../../../platform/http/app-error.js';
import { StorageService } from '../../../platform/storage/storage.service.js';
import { ServicesRepository } from '../work/services.repository.js';
import { createServicesRouter } from '../work/services.routes.js';

// PANs are sealed under this; a real deployment sets its own.
process.env.IDENTITY_NUMBER_KEY = randomBytes(32).toString('base64');
import { ServicesService } from '../work/services.service.js';

/** S5 over HTTP: the reference travels in a header, and the file is private. */
const migrationsFolder = fileURLToPath(new URL('../../../../db/migrations', import.meta.url));
const track = closeAfterEach();

async function setup(t: TestContext) {
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder });
  const [owner, stranger] = (
    await pg.query<{ id: string }>(
      `insert into identity.users(phone) values ('+919800009401'),('+919800009402') returning id`,
    )
  ).rows.map((r) => r.id) as [string, string];
  const providerId = (
    await pg.query<{ id: string }>(
      `insert into trades.providers(listing_code,posted_by_user_id,business_name,category,city,locality,status,published_at)
       values ('SRV-HTTP',$1,'Local repairs','plumbers','Hubballi','Vidyanagar','published',now()) returning id`,
      [owner],
    )
  ).rows[0]!.id;

  // The bearer token is the user's id: enough to tell owner from stranger.
  const identity = {
    async requireUser(token: string | undefined) {
      if (!token) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
      return { id: token, role: 'buyer', staffRoles: [] };
    },
    async requireAdmin() {
      throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
    },
    // Signed in at all is an admin here, for the one test of the review route.
    async requireVerifier(token: string | undefined) {
      if (!token) throw new UnauthorizedError('SESSION_REQUIRED', 'Sign in to continue');
      return { id: token, role: 'admin', staffRoles: ['head_admin'] };
    },
  };
  const store = new ServicesRepository(db as never);
  const storage = new StorageService(await mkdtemp(join(tmpdir(), 'checks-http-')));
  const app = express();
  app.use(express.json());
  app.use(
    '/v1/services',
    createServicesRouter(new ServicesService(store), identity as never, store, storage),
  );
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((done) => server.close(() => done())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/services/providers/${providerId}/checks`;

  const admin = base.replace('/providers/', '/admin/providers/');
  return { owner, stranger, base, admin };
}

test('the owner sends a PAN with its number in a header, and reads the file back privately', async (t) => {
  const { owner, base } = await setup(t);

  const sent = await fetch(`${base}/identity`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${owner}`,
      'content-type': 'application/pdf',
      'x-reference': 'abcde1234f',
      'x-file-name': 'pan.pdf',
    },
    body: '%PDF-1.4 pan',
  });
  assert.equal(sent.status, 200);
  // Kept sealed; even its owner gets it back masked.
  const body = await sent.text();
  assert.equal((JSON.parse(body) as { reference: string }).reference, '••••••234F');
  assert.ok(!body.includes('ABCDE1234F'));

  const file = await fetch(`${base}/identity/file`, {
    headers: { authorization: `Bearer ${owner}` },
  });
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('cache-control'), 'private, no-store');
  assert.equal(file.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(await file.text(), '%PDF-1.4 pan');
});

test('another owner gets a 404 for the file and the list', async (t) => {
  const { owner, stranger, base } = await setup(t);
  await fetch(`${base}/identity`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${owner}`,
      'content-type': 'application/pdf',
      'x-reference': 'ABCDE1234F',
    },
    body: '%PDF-1.4 pan',
  });

  const file = await fetch(`${base}/identity/file`, {
    headers: { authorization: `Bearer ${stranger}` },
  });
  const list = await fetch(base, { headers: { authorization: `Bearer ${stranger}` } });

  assert.equal(file.status, 404);
  assert.equal(list.status, 404);
});

test('a file that is not a JPEG, PNG, WebP or PDF is refused', async (t) => {
  const { owner, base } = await setup(t);

  const sent = await fetch(`${base}/identity`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${owner}`,
      'content-type': 'text/html',
      'x-reference': 'ABCDE1234F',
    },
    body: '<script>alert(1)</script>',
  });

  assert.equal(sent.status, 400);
  assert.equal(((await sent.json()) as { code: string }).code, 'FILE_TYPE_NOT_ALLOWED');
});

test('signed out gets a 401', async (t) => {
  const { base } = await setup(t);

  assert.equal((await fetch(base)).status, 401);
});

test('a file name in any script arrives URI-encoded and is stored as the owner wrote it', async (t) => {
  const { owner, base } = await setup(t);
  const send = (name: string) =>
    fetch(`${base}/identity`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${owner}`,
        'content-type': 'application/pdf',
        'x-reference': 'ABCDE1234F',
        'x-file-name': name,
      },
      body: '%PDF-1.4 pan',
    });

  const encoded = await send(encodeURIComponent('ಪ್ಯಾನ್ ಕಾರ್ಡ್.pdf'));
  assert.equal(((await encoded.json()) as { fileName: string }).fileName, 'ಪ್ಯಾನ್ ಕಾರ್ಡ್.pdf');
  // An older client's plain name with a stray % is kept, not refused.
  const plain = await send('100% clear.pdf');
  assert.equal(((await plain.json()) as { fileName: string }).fileName, '100% clear.pdf');
});

test('control and direction characters smuggled in by escaping are dropped from the name', async (t) => {
  const { owner, base } = await setup(t);
  const sent = await fetch(`${base}/identity`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${owner}`,
      'content-type': 'application/pdf',
      'x-reference': 'ABCDE1234F',
      'x-file-name': 'pan%00%0A%E2%80%AEfdp.pdf',
    },
    body: '%PDF-1.4 pan',
  });
  assert.equal(sent.status, 200);
  assert.equal(((await sent.json()) as { fileName: string }).fileName, 'panfdp.pdf');
});

test('an admin may still decide a check on a business of their own', async (t) => {
  // The route passes the reviewer's role on; without it, only a verifier's
  // rules would apply and this admin would be refused.
  const { owner, base, admin } = await setup(t);
  const auth = { authorization: `Bearer ${owner}` };
  await fetch(`${base}/identity`, {
    method: 'PUT',
    headers: { ...auth, 'content-type': 'application/pdf', 'x-reference': 'abcde1234f' },
    body: '%PDF-1.4 pan',
  });
  const listed = (await (await fetch(admin, { headers: auth })).json()) as {
    checks: { kind: string; uploadedAt: string }[];
  };
  const uploadedAt = listed.checks.find((check) => check.kind === 'identity')?.uploadedAt;

  const decided = await fetch(`${admin}/identity`, {
    method: 'PUT',
    headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'approved', uploadedAt }),
  });
  assert.equal(decided.status, 200, await decided.clone().text());
});
