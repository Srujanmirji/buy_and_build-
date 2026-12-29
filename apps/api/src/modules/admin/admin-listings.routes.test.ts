import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { ForbiddenError } from '../../platform/http/app-error.js';
import { createAdminRouter } from './admin.routes.js';

/** The search's filters arrive as query text; anything malformed is a 400. */
const ROW = {
  id: '6f1c2b0e-4f7a-4d2b-9c1e-2a3b4c5d6e7f',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK near the park',
  status: 'published',
  city: 'Hubballi',
  localityPublic: 'Vidyanagar',
  reviewerFeedback: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  owner: { id: '11111111-1111-4111-8111-111111111111', fullName: null, phone: '+919845012345' },
};

async function withServer(run: (base: string, calls: unknown[]) => Promise<void>, isAdmin = true) {
  const calls: unknown[] = [];
  const repository = {
    searchListings: async (input: unknown) => {
      calls.push(input);
      return { rows: [ROW], hasMore: true };
    },
  };
  const identity = {
    requireAdmin: async () => {
      if (!isAdmin) throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: 'admin-1' };
    },
  };
  const none = {} as never;
  // prettier-ignore
  const admin = createAdminRouter(repository as never, identity as never, none, none, none, none, none, none, none, none);
  // createApp's routers are positional; the admin one is the eighth.
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    await run(`http://127.0.0.1:${address.port}/v1/admin/listings`, calls);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('filters pass through trimmed, with paging defaults, and rows come back as the contract', async () => {
  await withServer(async (base, calls) => {
    const response = await fetch(`${base}?q=%20PROP-2026-000001%20&status=published&city=Hubballi`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      items: [{ ...ROW, createdAt: '2026-12-01T10:00:00.000Z' }],
      hasMore: true,
    });
    assert.deepEqual(calls, [
      { query: 'PROP-2026-000001', status: 'published', city: 'Hubballi', limit: 25, offset: 0 },
    ]);
  });
});

test('blank filters are no filter', async () => {
  await withServer(async (base, calls) => {
    assert.equal((await fetch(`${base}?q=%20&status=&city=`)).status, 200);
    assert.deepEqual(calls, [
      { query: undefined, status: undefined, city: undefined, limit: 25, offset: 0 },
    ]);
  });
});

test('a signed-in buyer is refused before anything is searched', async () => {
  await withServer(async (base, calls) => {
    assert.equal((await fetch(`${base}?q=9845012345`)).status, 403);
    assert.deepEqual(calls, []);
  }, false);
});

test('a bad status, limit or offset is a 400 and nothing is searched', async () => {
  await withServer(async (base, calls) => {
    for (const query of [
      'status=live',
      'limit=0',
      'limit=101',
      'limit=ten',
      'offset=-1',
      'offset=10001',
      'offset=1.5',
      'q=' + 'x'.repeat(101),
      // A repeated parameter arrives as a list, not text.
      'q=a&q=b',
      'limit=1&limit=2',
    ]) {
      assert.equal((await fetch(`${base}?${query}`)).status, 400, query);
    }
    assert.deepEqual(calls, []);
  });
});

test('a search sent in the body answers as the GET does, and counts as a read', async () => {
  await withServer(async (base, calls) => {
    // More than a minute's allowance of writes, all from one address.
    let status = 0;
    for (let sent = 0; sent <= 300; sent += 1) {
      const response = await fetch(`${base}/search`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ q: ' 98450 12345 ', limit: '10' }),
      });
      status = response.status;
      await response.arrayBuffer();
      if (status !== 200) break;
    }

    assert.equal(status, 200);
    assert.deepEqual(calls[0], {
      query: '98450 12345',
      status: undefined,
      city: undefined,
      limit: 10,
      offset: 0,
    });
  });
});

test('a search sent in the body asks for the same role', async () => {
  await withServer(async (base, calls) => {
    const response = await fetch(`${base}/search`, { method: 'POST' });

    assert.equal(response.status, 403);
    assert.deepEqual(calls, []);
  }, false);
});

test('every search sent in the body checks the role and reads its filters from the body', async () => {
  const seen: unknown[] = [];
  const record =
    <T>(result: T) =>
    async (input: unknown) => {
      seen.push(input);
      return result;
    };
  let viewerRole = '';
  const identity = {
    requireStaffRole: async (_token: unknown, roles: readonly string[]) => {
      if (!roles.includes(viewerRole)) throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
      return { id: 'admin-1' };
    },
  };
  const none = {} as never;
  // prettier-ignore
  const admin = createAdminRouter(
    { searchListings: record({ rows: [], hasMore: false }), listUsers: record([]) } as never,
    identity as never, { list: record([]) } as never, none, none, none, none, none, none, none,
    undefined, undefined, { listForAdmin: record({ counts: {}, rows: [] }) } as never,
  );
  // prettier-ignore
  const server = createApp(pino({ level: 'silent' }), undefined, undefined, undefined, undefined, undefined, undefined, undefined, admin).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  try {
    for (const [path, allowed, refused, body] of [
      ['listings', 'support', 'finance', { q: 'typed' }],
      ['users', 'catalogue_ops', 'finance', { q: 'typed' }],
      ['memberships', 'support', 'finance', { q: 'typed' }],
      ['audit-log', 'head_admin', 'support', { actor: 'typed' }],
    ] as const) {
      const search = (role: string): Promise<Response> => {
        viewerRole = role;
        return fetch(`http://127.0.0.1:${address.port}/v1/admin/${path}/search`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
      };
      seen.length = 0;
      assert.equal((await search(refused)).status, 403, path);
      assert.deepEqual(seen, [], path);
      assert.equal((await search(allowed)).status, 200, path);
      assert.match(JSON.stringify(seen), /"typed"/, path);
    }
  } finally {
    server.close();
    await once(server, 'close');
  }
});
