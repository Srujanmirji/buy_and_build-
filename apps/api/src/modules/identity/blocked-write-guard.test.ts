import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { dirname, join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { Router } from 'express';
import pino from 'pino';

import { createApp } from '../../app.js';
import { UnauthorizedError } from '../../platform/http/app-error.js';
import { IdentityService } from './identity.service.js';

/**
 * A blocked account may sign in and read, but not use the marketplace. That is
 * enforced once, in front of every router, so this reads the routers' source:
 * a new write route is blocked without anyone remembering to, and a new router
 * file fails here until it says where it is mounted.
 */

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../..');

type Mount = { prefix: string; values?: Record<string, string> };

/** Every file that builds a router, relative to src, and where main.ts and app.ts mount it. */
const MOUNTS: Record<string, readonly Mount[]> = {
  // Only passes requests on; listed so a route added there is checked too.
  'main.ts': [{ prefix: '' }],
  'modules/ads/ads.routes.ts': [{ prefix: '/ads' }],
  'modules/billing/billing.routes.ts': [{ prefix: '/membership' }],
  'modules/blocks/blocks.routes.ts': [{ prefix: '/blocks' }],
  'modules/catalogue/bulk-products.routes.ts': [{ prefix: '' }],
  'modules/delivery/delivery.routes.ts': [{ prefix: '/delivery' }],
  'modules/estate/documents/listing-documents.routes.ts': [{ prefix: '/listings' }],
  'modules/estate/listings/listings.routes.ts': [{ prefix: '/listings' }],
  'modules/estate/photos/listing-photos.routes.ts': [{ prefix: '/listings' }],
  'modules/estate/photos/listing-video.routes.ts': [
    { prefix: '/listings', values: { '${single}': 'video' } },
    { prefix: '/listings', values: { '${single}': 'voice-over' } },
  ],
  'modules/estate/places/places.routes.ts': [{ prefix: '/listings' }],
  'modules/estate/projects/projects.routes.ts': [{ prefix: '/projects' }],
  'modules/estate/reports/listing-reports.routes.ts': [{ prefix: '/listings' }],
  'modules/estate/reports/page-reports.routes.ts': [{ prefix: '/projects' }],
  'modules/estate/requirements/requirements.routes.ts': [{ prefix: '/listings' }],
  'modules/estate/saved-searches/saved-searches.routes.ts': [{ prefix: '/listings' }],
  'modules/geo/geo.routes.ts': [{ prefix: '/geo' }],
  'modules/identity/identity.routes.ts': [{ prefix: '/auth' }],
  'modules/notifications/inbox.routes.ts': [{ prefix: '/notifications' }],
  'modules/orders/materials.routes.ts': [{ prefix: '' }],
  'modules/billing/apple-webhook.routes.ts': [{ prefix: '' }],
  'modules/billing/play-webhook.routes.ts': [{ prefix: '' }],
  'modules/orders/orders.routes.ts': [{ prefix: '' }],
  'modules/premium/premium.routes.ts': [{ prefix: '/premium' }],
  'modules/referral/agent-applications.routes.ts': [{ prefix: '/agent-applications' }],
  'modules/referral/referral.routes.ts': [{ prefix: '/referral' }],
  'modules/reports/subject-reports.ts': [
    { prefix: '/catalogue', values: { reportPath: "'/skus/:code/reports'" } },
    { prefix: '/catalogue/sellers', values: { reportPath: "'/:sellerId/reports'" } },
    { prefix: '/providers', values: { reportPath: "'/:code/reports'" } },
    { prefix: '/listings/requirements', values: { reportPath: "'/:code/reports'" } },
    { prefix: '/listings/requirement-responses', values: { reportPath: "'/:code/reports'" } },
    { prefix: '/contact-reveals/received', values: { reportPath: "'/:code/reports'" } },
  ],
  'modules/reveals/reveals.routes.ts': [{ prefix: '/contact-reveals' }],
  'modules/seller/seller.routes.ts': [{ prefix: '/seller' }],
  'modules/support/support.routes.ts': [{ prefix: '/support' }],
  'modules/trades/trades.routes.ts': [{ prefix: '/providers' }],
  'modules/trades/verification/verification.routes.ts': [{ prefix: '/services' }],
  'modules/trades/work/services.routes.ts': [{ prefix: '/services' }],
  'platform/observability/observability.routes.ts': [{ prefix: '' }],
};

/** What a blocked account may still do, besides `/admin` routes, which check the staff role. */
const EXEMPT = [
  'POST /auth/msg91/verify',
  'POST /auth/otp/send',
  'POST /auth/otp/request',
  'POST /auth/logout',
  'POST /auth/logout-others',
  'PATCH /auth/me',
  'POST /auth/me/delete',
  'POST /auth/onboarding',
  'POST /support/tickets',
  'PUT /notifications/devices',
  'DELETE /notifications/devices',
  'POST /notifications/read-all',
  'POST /notifications/:notificationId/read',
  'POST /blocks',
  'DELETE /blocks/:blockId',
  'POST /premium/notice/ack',
  'POST /membership/cancel',
  'POST /payments/cashfree/webhook',
  'POST /payments/google-play/webhook',
  'POST /payments/apple/webhook',
  'POST /orders/payment/confirm',
  'POST /orders/:orderCode/cancel',
  'POST /ads/:adId/impressions',
  'PUT /listings/shortlist/:listingCode',
  'DELETE /listings/shortlist/:listingCode',
  'POST /listings/saved-searches',
  'DELETE /listings/saved-searches/:id',
  'POST /client-errors',
];

const isAdminRoute = (path: string) => /^(\/[^/]+){0,2}\/admin(\/|$)/.test(path);

function routerFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routerFiles(path);
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) return [];
    const isRouter = entry.name.endsWith('.routes.ts') || /\bRouter\(\)/.test(readFileSync(path, 'utf8'));
    return isRouter ? [relative(SRC, path).split(sep).join('/')] : [];
  });
}

const files = routerFiles(SRC).filter(
  (file) => file !== 'app.ts' && !file.startsWith('modules/admin/'),
);

function pathOf(argument: string, mount: Mount): string {
  const expression = Object.entries({
    "PAYMENT_WEBHOOK_PATH.replace('/v1', '')": "'/payments/cashfree/webhook'",
    PLAY_WEBHOOK_PATH: "'/payments/google-play/webhook'",
    APPLE_WEBHOOK_PATH: "'/payments/apple/webhook'",
    ...mount.values,
  }).reduce((text, [from, to]) => text.replaceAll(from, to), argument.trim());
  const literal = /^(['"`])(\/[^'"`$]*)\1$/.exec(expression);
  assert.ok(literal?.[2], `cannot read the route path from: ${argument}`);
  return `${mount.prefix}${literal[2]}`.replace(/(.)\/$/, '$1');
}

/** "METHOD /path" for every write route, as mounted under /v1. */
function writeRoutes(): string[] {
  return files.flatMap((file) => {
    const source = readFileSync(join(SRC, file), 'utf8');
    const calls = [
      ...source.matchAll(/router\s*\.\s*(post|put|patch|delete)\s*(?:<[^>]*>)?\(\s*((?:[^,(]|\([^)]*\))+),/g),
    ];
    return (MOUNTS[file] ?? []).flatMap((mount) =>
      calls.map((call) => `${call[1]!.toUpperCase()} ${pathOf(call[2]!, mount)}`),
    );
  });
}

const BLOCKED = 'blocked-session';
const ACTIVE = 'active-session';
const OTHER = 'other-session';

type Answer = { status: number; code?: string; retryAfter?: string };

async function withApp(
  run: (
    send: (route: string, token?: string, address?: string) => Promise<Answer>,
    lookups: () => number,
  ) => Promise<void>,
) {
  let lookups = 0;
  const real = new IdentityService(null as never, async () => '+919999900001');
  const identity = {
    requireNotBlocked: real.requireNotBlocked.bind(real),
    requireUser: (async (token: string | undefined) => {
      lookups += 1;
      if (token !== BLOCKED && token !== ACTIVE && token !== OTHER) throw new UnauthorizedError('SESSION_INVALID', 'expired');
      return { id: token, blockedAt: token === BLOCKED ? new Date() : null, blockedReason: null };
    }) as unknown as IdentityService['requireUser'],
  };

  // Every router answers 200, so a 403 can only have come from in front of them.
  const reached = Router().use((_request, response) => {
    response.status(200).json({});
  });
  const app = createApp(
    pino({ enabled: false }),
    reached, reached, reached, reached, reached, reached, reached, reached, reached, reached,
    reached, reached, reached, reached, reached, reached, reached, reached, reached,
    undefined,
    identity,
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    await run(async (route, token, address) => {
      const [method = '', path = ''] = route.split(' ');
      const response = await fetch(`${origin}/v1${path.replace(/:\w+/g, 'x1')}`, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(address ? { 'x-real-ip': address } : {}),
        },
      });
      const body = (await response.json()) as { code?: string };
      const retryAfter = response.headers.get('retry-after');
      return {
        status: response.status,
        ...(body.code ? { code: body.code } : {}),
        ...(retryAfter ? { retryAfter } : {}),
      };
    }, () => lookups);
  } finally {
    server.close();
  }
}

test('every router file says where it is mounted', () => {
  assert.deepEqual(files.filter((file) => !(file in MOUNTS)), [], 'Add the new router file to MOUNTS.');
  assert.deepEqual(Object.keys(MOUNTS).filter((file) => !files.includes(file)), []);
});

test('every exemption is a route that exists', () => {
  const routes = new Set(writeRoutes());
  assert.deepEqual(EXEMPT.filter((route) => !routes.has(route)), []);
});

test('a blocked session is refused on every write route that is not exempt', async () => {
  const routes = writeRoutes().filter((route) => !EXEMPT.includes(route) && !isAdminRoute(route.split(' ')[1]!));
  assert.ok(routes.length > 50, `only found ${routes.length} routes`);

  await withApp(async (send, lookups) => {
    const wrong: string[] = [];
    for (const route of routes) {
      const before = lookups();
      const answer = await send(route, BLOCKED);
      if (answer.status !== 403 || answer.code !== 'ACCOUNT_BLOCKED' || lookups() !== before + 1) {
        wrong.push(`${route} -> ${answer.status} ${answer.code ?? ''}`);
      }
    }
    assert.deepEqual(wrong, []);
  });
});

test('exempt and admin routes are not blocked, and cost no session lookup', async () => {
  const routes = writeRoutes().filter((route) => EXEMPT.includes(route) || isAdminRoute(route.split(' ')[1]!));

  await withApp(async (send, lookups) => {
    const wrong: string[] = [];
    for (const route of routes) {
      const answer = await send(route, BLOCKED);
      if (answer.status !== 200) wrong.push(`${route} -> ${answer.status} ${answer.code ?? ''}`);
    }
    assert.deepEqual(wrong, []);
    assert.equal(lookups(), 0);
  });
});

test('reads, anonymous writes, bad sessions and active accounts pass through', async () => {
  await withApp(async (send, lookups) => {
    assert.equal((await send('GET /listings', BLOCKED)).status, 200);
    assert.equal((await send('POST /listings')).status, 200);
    assert.equal(lookups(), 0);
    assert.equal((await send('POST /listings', 'expired')).status, 200);
    assert.equal((await send('POST /listings', ACTIVE)).status, 200);
    assert.equal((await send('POST /LISTINGS/', BLOCKED)).code, 'ACCOUNT_BLOCKED');
  });
});

test('one account is held to 150 writes a minute, from however many addresses', async () => {
  await withApp(async (send) => {
    let visitor = 0;
    const write = (token?: string, route = 'POST /listings') => {
      visitor += 1;
      return send(route, token, `10.1.${visitor >> 8}.${visitor & 255}`);
    };
    const statuses = async (count: number, call: () => Promise<Answer>) => {
      const seen = new Set<number>();
      for (let i = 0; i < count; i += 1) seen.add((await call()).status);
      return [...seen];
    };

    // Reads, exempt writes and writes with no session are not counted.
    assert.deepEqual(await statuses(160, () => write(ACTIVE, 'GET /listings')), [200]);
    assert.deepEqual(await statuses(160, () => write(ACTIVE, 'POST /client-errors')), [200]);
    assert.deepEqual(await statuses(160, () => write()), [200]);

    assert.deepEqual(await statuses(150, () => write(ACTIVE)), [200]);

    const refused = await write(ACTIVE);
    assert.equal(refused.status, 429);
    assert.equal(refused.code, 'RATE_LIMITED');
    assert.equal(refused.retryAfter, '60');

    assert.equal((await write(OTHER)).status, 200);
    assert.equal((await write(ACTIVE, 'GET /listings')).status, 200);
    assert.equal((await write(ACTIVE, 'POST /client-errors')).status, 200);
  });
});
