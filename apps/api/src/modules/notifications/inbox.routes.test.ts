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

async function serve() {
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
  const identity = {
    requireUser: async (token: string | undefined) => {
      if (token !== 'me') throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
      return { id: 'user-me' };
    },
  };

  const none = Array.from({ length: 18 }, () => undefined);
  const server = createApp(pino({ level: 'silent' }), ...none, createInboxRouter(inbox, identity as never)).listen(
    0,
    '127.0.0.1',
  );
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');

  const call = (path: string, init: RequestInit & { as?: string } = {}) =>
    fetch(`http://127.0.0.1:${address.port}/v1/notifications${path}`, {
      ...init,
      headers: init.as ? { cookie: `${SESSION_COOKIE}=${init.as}` } : {},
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
