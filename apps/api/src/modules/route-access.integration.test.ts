import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { closeAfterEach } from '../platform/database/test-databases.js';
import { recordMounts, watchRoutes } from '../test-support/route-walk.js';
import { buildApp, seed, SWEEP_ENV } from '../test-support/whole-app.js';
import { NotificationsRepository } from './notifications/notifications.repository.js';
import { NotificationsService } from './notifications/notifications.service.js';

/**
 * Every route needs a signed-in person unless it is named in PUBLIC. A new route
 * that answers a stranger with anything but 401 or 403 fails here until it asks
 * for a session, or is written down with the reason it does not.
 */
const here = dirname(fileURLToPath(import.meta.url));
const track = closeAfterEach();

/**
 * "METHOD /path/:pattern" and why a stranger may call it. An entry answers below
 * 400, unless the error it answers with is written beside the reason: a route
 * that starts asking for a session then fails either way.
 */
const health = 'health check';
const signIn = 'how a person signs in';
const published = 'a published page, or a file shown on one';
const reference = 'reference data for the public pages';
const webhook = 'called by the payment provider; its signature is what is checked';
const PUBLIC: Record<string, string | [status: number, why: string]> = {
  'GET /live': health,
  'GET /health': health,
  'GET /health/recent': health,
  'POST /v1/auth/msg91/verify': [400, signIn],
  'POST /v1/auth/otp/send': [400, signIn],
  'POST /v1/auth/otp/request': [400, signIn],
  'POST /v1/auth/logout': 'clears the cookie, signed in or not',
  'GET /v1/listings/search': published,
  'GET /v1/listings/sitemap': published,
  'GET /v1/listings/public/:listingCode': published,
  'GET /v1/listings/public/:listingCode/similar': published,
  'GET /v1/listings/public/:listingCode/unavailable': published,
  'POST /v1/listings/public/:listingCode/views': 'counts a read of a published page',
  'GET /v1/listings/places': published,
  'GET /v1/listings/places/:citySlug': published,
  'GET /v1/listings/places/:citySlug/:localitySlug': published,
  'GET /v1/listings/photos/:photoId': published,
  'GET /v1/listings/videos/:videoId': published,
  'GET /v1/listings/voice-overs/:videoId': published,
  'GET /v1/catalogue/facets': published,
  'GET /v1/catalogue/categories': reference,
  'GET /v1/catalogue/sitemap': published,
  'GET /v1/catalogue/skus': published,
  'GET /v1/catalogue/skus/:skuCode/sellers': published,
  'GET /v1/catalogue/skus/:skuCode/options': published,
  'GET /v1/catalogue/sellers': published,
  'GET /v1/catalogue/sellers/:sellerId': published,
  'GET /v1/catalogue/photos/:photoId': published,
  'POST /v1/payments/cashfree/webhook': [400, webhook],
  'POST /v1/payments/google-play/webhook': [503, webhook],
  'POST /v1/payments/apple/webhook': [503, webhook],
  'GET /v1/geo/suggest': reference,
  'GET /v1/geo/areas': reference,
  'GET /v1/geo/nearest': reference,
  'GET /v1/geo/pincodes/:pincode': reference,
  'GET /v1/providers/category-counts': published,
  'GET /v1/providers/search': published,
  'GET /v1/providers/:listingCode': published,
  'POST /v1/client-errors': 'error reports from the website and app, signed in or not',
  'GET /v1/premium': 'the plan and its price, shown before sign-in',
  'GET /v1/materials/ordering': 'whether the checkout is open, shown before sign-in',
  'POST /v1/support/tickets': [400, 'help must be reachable by someone who cannot sign in'],
  'GET /v1/services/catalogue': reference,
  'GET /v1/services/offerings': published,
  'GET /v1/services/experts': published,
  'GET /v1/services/professionals/:code': published,
  'GET /v1/services/portfolio/:id/image/:file': published,
  'POST /v1/services/provider-enquiries': [400, 'a business asks to join before it has an account'],
  'GET /v1/projects/search': published,
  'GET /v1/projects/public/:projectCode': published,
  'GET /v1/projects/builders': published,
  'GET /v1/projects/builders/:slug': published,
  'GET /v1/projects/media/:mediaId': published,
  'GET /v1/ads': published,
  'POST /v1/ads/:adId/impressions': 'counts a showing of a live ad',
  'GET /v1/ads/:adId/click': 'a live ad is a public link',
  'GET /v1/ads/:adId/image': published,
};

/** Where the pattern's own values would not find the record, or a query is needed. */
const urls = (ids: Awaited<ReturnType<typeof seed>>): Record<string, string> => ({
  // A paused listing: the one kind this page answers for.
  'GET /v1/listings/public/:listingCode/unavailable':
    '/v1/listings/public/PROP-2026-000906/unavailable',
  'GET /v1/listings/voice-overs/:videoId': `/v1/listings/voice-overs/${ids.voiceId}`,
  'GET /v1/catalogue/photos/:photoId': `/v1/catalogue/photos/${ids.productPhotoId}`,
  'GET /v1/catalogue/sellers': '/v1/catalogue/sellers?pincode=580021',
  'GET /v1/catalogue/sellers/:sellerId': `/v1/catalogue/sellers/${ids.sellerId}?pincode=580021`,
  'GET /v1/catalogue/skus/:skuCode/sellers': '/v1/catalogue/skus/SKU-7Q/sellers?pincode=580021',
  'GET /v1/geo/areas': '/v1/geo/areas?district=Dharwad',
  'GET /v1/geo/nearest': '/v1/geo/nearest?lat=15.36&lng=75.12',
  'GET /v1/providers/category-counts': '/v1/providers/category-counts?city=Hubballi',
  'GET /v1/providers/:listingCode': '/v1/providers/SRV-2026-000901',
  'GET /v1/services/portfolio/:id/image/:file': `/v1/services/portfolio/${ids.portfolioId}/image/${ids.portfolioFile}`,
  'GET /v1/ads': '/v1/ads?placement=properties_landing',
});

/**
 * Valid bodies for the routes that read the body before the session, so that
 * what they answer a stranger is the session check.
 */
const BODIES: Record<string, object> = {
  'POST /v1/auth/me/phone/confirm': { code: '123456' },
  'POST /v1/auth/me/phone/code': { phone: '9800000001' },
  'POST /v1/auth/me/phone': { phone: '9800000001', code: '123456' },
  'POST /v1/auth/onboarding': { fullName: 'A Stranger', city: 'Hubballi', pincode: '580021' },
};

test('every route asks who is calling, except a named public list', async (t) => {
  const saved = Object.keys(SWEEP_ENV).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, SWEEP_ENV);
  const storageDir = await mkdtemp(join(tmpdir(), 'bnb-access-'));
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return rm(storageDir, { recursive: true, force: true });
  });
  const pg = track(new PGlite({ extensions: { pg_trgm } }));
  const db = drizzle(pg);
  await migrate(db, { migrationsFolder: join(here, '../../db/migrations') });
  const ids = await seed(pg, storageDir);

  const stopRecording = recordMounts();
  const app = buildApp(
    db as never,
    storageDir,
    new NotificationsService(new NotificationsRepository()),
  );
  stopRecording();
  const reached = new Set<string>();
  const routes = watchRoutes(app, reached);
  assert.ok(
    routes.length > 250,
    `found only ${routes.length} routes; is the route list being read?`,
  );

  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  // Real-looking, and seeded where a route could look the record up first.
  const params: Record<string, string> = {
    adId: ids.adId,
    agentCode: 'BNBAUDIT7',
    citySlug: 'hubballi',
    code: 'SRV-2026-000901',
    documentId: ids.documentId,
    file: ids.portfolioFile,
    kind: ids.checkKind,
    listingCode: 'PROP-2026-000901',
    listingId: ids.listingId,
    localitySlug: 'vidyanagar',
    mediaId: ids.projectMediaId,
    orderCode: 'ORD-2026-000901',
    photoId: ids.photoId,
    pincode: '580021',
    projectCode: 'PRJ-2026-000901',
    projectId: ids.projectId,
    requirementId: ids.requirementId,
    sellerId: ids.sellerId,
    skuCode: 'SKU-7Q',
    slug: 'audit-builders',
    videoId: ids.videoId,
    withdrawalId: ids.withdrawalId,
  };

  const overrides = urls(ids);
  const problems: string[] = [];
  const open = new Set<string>();
  let visitor = 0;
  for (const { name, method, path } of routes) {
    const route = `${method} ${path}`;
    const url =
      overrides[route] ??
      path.replace(/:(\w+)/g, (_match, param: string) => params[param] ?? crypto.randomUUID());
    reached.clear();
    visitor += 1;
    const response = await fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      redirect: 'manual',
      headers: {
        // The per-address limits are not what is under test.
        'x-real-ip': `10.8.${visitor >> 8}.${visitor & 255}`,
        ...(method === 'GET' ? {} : { 'content-type': 'application/json' }),
      },
      body: method === 'GET' ? undefined : JSON.stringify(BODIES[route] ?? {}),
    });
    const text = await response.text();
    const isRefused = response.status === 401 || response.status === 403;
    if (!reached.has(name)) problems.push(`${route} (${url}): the request never got to this route`);
    if (!isRefused) open.add(route);
    const entry = PUBLIC[route];
    const isExpected = Array.isArray(entry) ? response.status === entry[0] : response.status < 400;
    if (!isRefused && (entry === undefined || !isExpected)) {
      problems.push(`${route} -> ${response.status} to a stranger ${text.slice(0, 200)}`);
    }
  }

  const unused = [...Object.keys(BODIES), ...Object.keys(overrides)].filter(
    (route) => !routes.some((found) => `${found.method} ${found.path}` === route),
  );
  assert.deepEqual(unused, [], 'bodies or addresses for routes that no longer exist');
  for (const route of Object.keys(PUBLIC)) {
    if (!open.has(route))
      problems.push(`${route}: on the public list, but gone or now asks for a session`);
  }
  assert.deepEqual(problems, [], problems.join('\n'));
  t.diagnostic(`${routes.length} routes; ${open.size} open to anyone`);
});

test('the test app builds every router the server does', async () => {
  const routers = async (file: string) => {
    const source = await readFile(join(here, file), 'utf8');
    return [...source.matchAll(/\b(create\w*Router)\(/g)].map((match) => match[1]!).sort();
  };

  assert.deepEqual(await routers('../test-support/whole-app.ts'), await routers('../main.ts'));
});
