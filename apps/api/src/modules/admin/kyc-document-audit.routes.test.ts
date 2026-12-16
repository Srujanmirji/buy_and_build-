import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { createAgentApplicationsRouter } from '../referral/agent-applications.routes.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { createAdminRouter } from './admin.routes.js';

/**
 * Every look at a seller's or an agent's identity documents is logged, and
 * logged first: if the log cannot be written, nothing is shown. The privacy
 * policy promises that every access is recorded.
 */
const DOC_ID = '11111111-1111-4111-8111-111111111111';
const APP_ID = '22222222-2222-4222-8222-222222222222';
const PDF = '%PDF-1.4 a PAN card';

interface Audited {
  action: string;
  actorUserId: string | null;
  subjectType: string;
  subjectId: string;
}

async function withServer(
  auditFails: boolean,
  run: (
    get: (path: string, init?: RequestInit) => Promise<Response>,
    audited: Audited[],
    reads: string[],
  ) => Promise<void>,
) {
  const audited: Audited[] = [];
  const reads: string[] = [];
  const identity = {
    requireAdmin: async (token: string | undefined) => {
      if (token === undefined) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      if (token !== 'admin') throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: 'admin-1', role: 'admin', staffRoles: ['head_admin'] };
    },
    requireUser: async () => ({ id: 'admin-1' }),
    requireVerifier: async (token: string | undefined) => identity.requireAdmin(token),
  };
  const audit = {
    record: async (entry: Audited) => void audited.push(entry),
    recordBefore: async (entry: Audited) => {
      if (auditFails) throw new Error('audit table unavailable');
      audited.push(entry);
    },
    list: async () => [],
  };
  const file = (who: string) => {
    reads.push(who);
    return {
      stream: Readable.from([Buffer.from(PDF)]),
      contentType: 'application/pdf',
      sizeBytes: PDF.length,
      originalName: 'pan.pdf',
    };
  };
  const documents = [{ id: DOC_ID, kind: 'pan', originalName: 'pan.pdf' }];
  const seller = {
    documentsForReview: async () => {
      reads.push('seller-list');
      return documents;
    },
    readDocumentForReview: async () => file('seller-file'),
    review: async (input: { reviewerStaffRoles?: readonly string[] }) => {
      reads.push(`seller-review as ${input.reviewerStaffRoles}`);
      return { status: 'approved', referenceNumber: 'SA-1' };
    },
  };
  const agents = {
    documentsForReview: async () => {
      reads.push('agent-list');
      return documents;
    },
    readDocumentForReview: async () => file('agent-file'),
  };
  const none = {} as never;
  // prettier-ignore
  const admin = createAdminRouter(none, identity as never, audit as never, none, none, seller as never, none, none, none, none, none);
  const agentRouter = createAgentApplicationsRouter(
    agents as never,
    identity as never,
    audit as never,
  );
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin, undefined, undefined, undefined, undefined, undefined, agentRouter).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const get = (path: string, init: RequestInit = {}) =>
    fetch(`http://127.0.0.1:${address.port}${path}`, {
      ...init,
      headers: { cookie: `${SESSION_COOKIE}=admin`, 'content-type': 'application/json' },
    });

  try {
    await run(get, audited, reads);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

const ROUTES = [
  {
    path: `/v1/admin/seller-applications/${APP_ID}/documents`,
    action: 'kyc.documents_listed',
    read: 'seller-list',
  },
  {
    path: `/v1/admin/seller-applications/documents/${DOC_ID}/file`,
    action: 'kyc.document_viewed',
    read: 'seller-file',
  },
  {
    path: `/v1/agent-applications/admin/${APP_ID}/documents`,
    action: 'kyc.documents_listed',
    read: 'agent-list',
  },
  {
    path: `/v1/agent-applications/admin/documents/${DOC_ID}/file`,
    action: 'kyc.document_viewed',
    read: 'agent-file',
  },
];

for (const route of ROUTES) {
  test(`${route.path.split('/').slice(2, 4).join(' ')} ${route.read}: logged with who and what`, async () => {
    await withServer(false, async (get, audited, reads) => {
      const response = await get(route.path);
      assert.equal(response.status, 200);
      await response.arrayBuffer();

      assert.deepEqual(reads, [route.read]);
      const entry = audited.find((a) => a.action === route.action);
      assert.ok(entry, `expected ${route.action}`);
      assert.equal(entry.actorUserId, 'admin-1');
    });
  });

  test(`${route.path.split('/').slice(2, 4).join(' ')} ${route.read}: no log, nothing shown`, async () => {
    await withServer(true, async (get, _audited, reads) => {
      const response = await get(route.path);
      assert.equal(response.status, 503);
      assert.deepEqual(reads, [], 'nothing is read before the access is recorded');
    });
  });
}

test('a seller decision carries the reviewer role, so the own-application rule can tell an admin', async () => {
  await withServer(false, async (get, _audited, reads) => {
    const response = await get(`/v1/admin/seller-applications/${APP_ID}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'approved' }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(reads, ['seller-review as head_admin']);
  });
});
