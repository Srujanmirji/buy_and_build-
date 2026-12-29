import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

import pino from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { SESSION_COOKIE } from '../identity/session-cookie.js';
import { createInboxRouter } from './inbox.routes.js';

/** The HTTP edge of the inbox: signed in only, paging kept in range, ids checked. */
const ID = '3f1c1d6e-1111-4a4a-9b9b-000000000001';

async function serve(logLines: Record<string, unknown>[] = []) {
  const calls: { method: string; args: unknown[] }[] = [];
  const inbox = {
    page: async (...args: unknown[]) => {
      calls.push({ method: 'page', args });
      return {
        items: [
          {
            id: ID,
            kind: 'order_delivered',
            title: 'Delivered',
            body: 'It arrived.',
            link: '/order/BNB-1',
            createdAt: new Date('2026-12-05T10:00:00Z'),
            readAt: null,
          },
        ],
        hasMore: false,
        unreadCount: 1,
      };
    },
    markRead: async (...args: unknown[]) => {
      calls.push({ method: 'markRead', args });
    },
    markAllRead: async (...args: unknown[]) => {
      calls.push({ method: 'markAllRead', args });
    },
  };
  const devices = {
    register: async (...args: unknown[]) => {
      calls.push({ method: 'register', args });
    },
    remove: async (...args: unknown[]) => {
      calls.push({ method: 'remove', args });
    },
  };
  const identity = {
    requireUser: async (token: string | undefined) => {
      const isLive = token === 'me' || (token === 'ends-meanwhile' && calls.length === 0);
      if (!isLive) throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      return { id: 'user-me' };
    },
  };

  const logger = pino({ level: 'info' }, { write: (line: string) => logLines.push(JSON.parse(line)) });
  const none = Array.from({ length: 18 }, () => undefined);
  const server = createApp(logger, ...none, createInboxRouter(inbox, devices, identity as never)).listen(
    0,
    '127.0.0.1',
  );
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const call = (path: string, init: RequestInit & { as?: string } = {}) =>
    fetch(`http://127.0.0.1:${address.port}/v1/notifications${path}`, {
      ...init,
      headers: {
        ...(init.as ? { cookie: `${SESSION_COOKIE}=${init.as}` } : {}),
        ...(init.body ? { 'content-type': 'application/json' } : {}),
      },
    });

  return {
    calls,
    call,
    close: async () => {
      server.close();
      await once(server, 'close');
    },
  };
}

test('signed out gets 401 on every inbox route', async () => {
  const app = await serve();
  try {
    assert.equal((await app.call('')).status, 401);
    assert.equal((await app.call(`/${ID}/read`, { method: 'POST' })).status, 401);
    assert.equal((await app.call('/read-all', { method: 'POST' })).status, 401);
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test('the list is the caller own page, with defaults and the contract shape', async () => {
  const app = await serve();
  try {
    const response = await app.call('', { as: 'me' });
    assert.equal(response.status, 200);
    const body = (await response.json()) as Record<string, unknown>;

    assert.deepEqual(app.calls[0]?.args, ['user-me', 1, 20]);
    assert.equal(body.page, 1);
    assert.equal(body.limit, 20);
    assert.equal(body.unreadCount, 1);
    assert.equal(body.hasMore, false);
    assert.deepEqual((body.items as unknown[])[0], {
      id: ID,
      kind: 'order_delivered',
      title: 'Delivered',
      body: 'It arrived.',
      link: '/order/BNB-1',
      createdAt: '2026-12-05T10:00:00.000Z',
      readAt: null,
    });
  } finally {
    await app.close();
  }
});

test('paging is clamped into range rather than refused', async () => {
  const app = await serve();
  try {
    await app.call('?page=0&limit=500', { as: 'me' });
    await app.call('?page=abc&limit=-3', { as: 'me' });
    await app.call('?page=3&limit=10', { as: 'me' });

    assert.deepEqual(
      app.calls.map((call) => call.args),
      [
        ['user-me', 1, 50],
        ['user-me', 1, 20],
        ['user-me', 3, 10],
      ],
    );
  } finally {
    await app.close();
  }
});

test('mark read is 204 for the caller, and a non-uuid id reaches nothing', async () => {
  const app = await serve();
  try {
    assert.equal((await app.call(`/${ID}/read`, { method: 'POST', as: 'me' })).status, 204);
    assert.equal((await app.call('/not-a-uuid/read', { method: 'POST', as: 'me' })).status, 204);
    assert.equal((await app.call('/read-all', { method: 'POST', as: 'me' })).status, 204);

    assert.deepEqual(
      app.calls.map((call) => [call.method, ...call.args]),
      [
        ['markRead', 'user-me', ID],
        ['markAllRead', 'user-me'],
      ],
    );
  } finally {
    await app.close();
  }
});

const TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';
const json = (method: 'PUT' | 'DELETE', body: unknown, as?: string) => ({ method, body: JSON.stringify(body), as });

test('signed out gets 401 on both device routes, and nothing is stored', async () => {
  const app = await serve();
  try {
    assert.equal((await app.call('/devices', json('PUT', { token: TOKEN, platform: 'ios' }))).status, 401);
    assert.equal((await app.call('/devices', json('DELETE', { token: TOKEN }))).status, 401);
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test("registering stores the token against the caller's account", async () => {
  const app = await serve();
  try {
    const response = await app.call('/devices', json('PUT', { token: TOKEN, platform: 'ios' }, 'me'));

    assert.equal(response.status, 204);
    assert.deepEqual(app.calls, [{ method: 'register', args: ['user-me', TOKEN, 'ios'] }]);
  } finally {
    await app.close();
  }
});

test('a session that ends while a phone is being registered leaves no phone behind', async () => {
  const app = await serve();
  try {
    const response = await app.call('/devices', json('PUT', { token: TOKEN, platform: 'ios' }, 'ends-meanwhile'));

    assert.equal(response.status, 401);
    assert.deepEqual(
      app.calls.map(({ method, args }) => [method, args[0], args[1]]),
      [
        ['register', 'user-me', TOKEN],
        ['remove', 'user-me', TOKEN],
      ],
    );
  } finally {
    await app.close();
  }
});

test('removing is 204 and scoped to the caller, whoever holds the token', async () => {
  const app = await serve();
  try {
    const response = await app.call('/devices', json('DELETE', { token: TOKEN }, 'me'));

    assert.equal(response.status, 204);
    assert.deepEqual(app.calls, [{ method: 'remove', args: ['user-me', TOKEN] }]);
  } finally {
    await app.close();
  }
});

test('a token or platform the contract refuses is a 400, before the database', async () => {
  const app = await serve();
  try {
    const refused = [
      { token: 'FirebaseToken[abc]', platform: 'android' },
      { token: `ExponentPushToken[${'x'.repeat(200)}]`, platform: 'android' },
      // The database CHECK would refuse this one too: nothing between the brackets.
      { token: 'ExponentPushToken[]', platform: 'android' },
      { token: 'ExponentPushToken[abc]]', platform: 'android' },
      { token: ' ExponentPushToken[abc]', platform: 'android' },
      // Control characters, spaces and non-ASCII: Expo tokens are visible ASCII, and NUL fails in Postgres.
      { token: 'ExponentPushToken[abc\u0000]', platform: 'android' },
      { token: 'ExponentPushToken[ab\tc]', platform: 'android' },
      { token: 'ExponentPushToken[ab c]', platform: 'android' },
      { token: 'ExponentPushToken[abc\u00e9]', platform: 'android' },
      { token: TOKEN, platform: 'windows' },
      { token: TOKEN },
      { platform: 'ios' },
      { token: 42, platform: 'ios' },
    ];
    for (const body of refused) {
      const response = await app.call('/devices', json('PUT', body, 'me'));
      assert.equal(response.status, 400, JSON.stringify(body));
      assert.equal(((await response.json()) as { code: string }).code, 'INVALID_REQUEST_BODY');
    }
    for (const body of [{ token: 'FirebaseToken[abc]' }, { token: 'ExponentPushToken[]' }, {}]) {
      assert.equal((await app.call('/devices', json('DELETE', body, 'me'))).status, 400, JSON.stringify(body));
    }
    assert.equal(app.calls.length, 0);
  } finally {
    await app.close();
  }
});

test('the request log names the path and never the token', async () => {
  const lines: Record<string, unknown>[] = [];
  const app = await serve(lines);
  try {
    await app.call('/devices', json('PUT', { token: TOKEN, platform: 'ios' }, 'me'));
    await app.call('/devices', json('DELETE', { token: TOKEN }, 'me'));
    await app.call('/devices', json('PUT', { token: `${TOKEN}x`, platform: 'ios' }, 'me'));

    const completed = lines.filter((line) => line.msg === 'request completed');
    assert.equal(completed.length, 3);
    // `route` is the full path; `path` is relative to the router, as on every mounted route.
    for (const line of completed) assert.equal(line.route, '/v1/notifications/devices');
    const everything = JSON.stringify(lines);
    assert.ok(!everything.includes('ExponentPushToken'), 'no token anywhere in the log');
  } finally {
    await app.close();
  }
});
