import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express, { type Router } from 'express';
import { pino } from 'pino';

import { ForbiddenError, UnauthorizedError } from '../../platform/http/app-error.js';
import { createErrorHandler } from '../../platform/http/error.middleware.js';
import { createAdsRouter } from '../ads/ads.routes.js';
import { createListingDocumentsRouter } from '../estate/documents/listing-documents.routes.js';
import { createEstateRouter } from '../estate/listings/listings.routes.js';
import { createProjectsRouter } from '../estate/projects/projects.routes.js';
import { createListingReportsRouter } from '../estate/reports/listing-reports.routes.js';
import { createPageReportsRouter } from '../estate/reports/page-reports.routes.js';
import { createAgentApplicationsRouter } from '../referral/agent-applications.routes.js';
import { createReferralRouter } from '../referral/referral.routes.js';
import { createSubjectReportsRouter } from '../reports/subject-reports.js';
import { createServicesRouter } from '../trades/work/services.routes.js';
import { createBulkProductsRouter } from '../catalogue/bulk-products.routes.js';
import { createAdminRouter } from './admin.routes.js';

/**
 * Every admin route refuses a visitor with no session (401) and a signed-in
 * buyer (403), before it touches any data.
 *
 * Routes are read from the routers themselves, so a new admin route is covered
 * the moment it is added. The services behind them are stubs that fail if
 * called: a route that reaches one has no guard in front of it.
 */
const BUYER_TOKEN = 'buyer-session';
const VERIFIER_TOKEN = 'verifier-session';
const SAMPLE_ID = '11111111-1111-4111-8111-111111111111';

const identity = {
  async requireUser(token: string | undefined) {
    if (token !== BUYER_TOKEN && token !== VERIFIER_TOKEN)
      throw new UnauthorizedError('UNAUTHENTICATED', 'Sign in');
    const role = token === VERIFIER_TOKEN ? 'verifier' : 'buyer';
    return { id: SAMPLE_ID, role, phone: '+919800000001' };
  },
  async requireAdmin(token: string | undefined) {
    await identity.requireUser(token);
    throw new ForbiddenError('ADMIN_REQUIRED', 'Admins only');
  },
  async requireRecentStaffRole(token: string | undefined) {
    return identity.requireAdmin(token);
  },
  async requireVerifier(token: string | undefined) {
    const user = await identity.requireUser(token);
    if (user.role !== 'verifier') throw new ForbiddenError('VERIFIER_REQUIRED', 'Verifiers only');
    return user;
  },
};

/** Any call on this fails the request with a 500 the test reports. */
const unreachable = new Proxy(
  {},
  {
    get: (_target, key) =>
      key === 'then'
        ? undefined
        : () => {
            throw new Error(`reached ${String(key)} without an admin check`);
          },
  },
) as never;

const id = identity as never;
const pass: express.RequestHandler = (_request, _response, next) => next();

/** Each router, where it is mounted, and which of its routes are admin-only. */
const ROUTERS: Array<{
  name: string;
  mount: string;
  router: Router;
  adminOnly: (path: string) => boolean;
}> = [
  {
    name: 'admin',
    mount: '/v1/admin',
    // prettier-ignore
    router: createAdminRouter(unreachable, id, unreachable, unreachable, unreachable, unreachable, unreachable, unreachable, unreachable, unreachable),
    adminOnly: () => true,
  },
  ...(
    [
      // Mounted where main.ts and app.ts mount them, so paths cannot collide.
      ['ads', '/v1/ads', createAdsRouter(unreachable, id, pass)],
      ['projects', '/v1/projects', createProjectsRouter(unreachable, id, pass)],
      ['page reports', '/v1/projects', createPageReportsRouter(unreachable, id)],
      ['listings', '/v1/listings', createEstateRouter(unreachable, id, pass)],
      ['listing documents', '/v1/listings', createListingDocumentsRouter(unreachable, id)],
      ['listing reports', '/v1/listings', createListingReportsRouter(unreachable, id)],
      [
        'provider reports',
        '/v1/providers',
        createSubjectReportsRouter('/:code/reports', unreachable, id),
      ],
      [
        'material reports',
        '/v1/catalogue',
        createSubjectReportsRouter('/skus/:code/reports', unreachable, id),
      ],
      [
        'seller reports',
        '/v1/catalogue/sellers',
        createSubjectReportsRouter('/:code/reports', unreachable, id),
      ],
      [
        'requirement reports',
        '/v1/listings/requirements',
        createSubjectReportsRouter('/:code/reports', unreachable, id),
      ],
      [
        'response reports',
        '/v1/listings/requirement-responses',
        createSubjectReportsRouter('/:code/reports', unreachable, id),
      ],
      [
        'lead reports',
        '/v1/contact-reveals/received',
        createSubjectReportsRouter('/:code/reports', unreachable, id),
      ],
      ['bulk products', '/v1', createBulkProductsRouter(unreachable, unreachable, id, unreachable)],
      [
        'agent applications',
        '/v1/agent-applications',
        createAgentApplicationsRouter(unreachable, id, unreachable),
      ],
      ['referral', '/v1/referral', createReferralRouter(unreachable, id)],
      ['services', '/v1/services', createServicesRouter(unreachable, id, unreachable, unreachable)],
    ] as const
  ).map(([name, mount, router]) => ({
    name,
    mount,
    router,
    adminOnly: (path: string) => path.split('/').includes('admin'),
  })),
];

type Layer = { route?: { path: string | string[]; methods: Record<string, boolean> } };

function adminRoutes() {
  return ROUTERS.flatMap(({ name, mount, router, adminOnly }) =>
    (router.stack as Layer[]).flatMap((layer) => {
      if (!layer.route) return [];
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const methods = Object.keys(layer.route.methods).filter((method) => method !== '_all');
      return paths.filter(adminOnly).flatMap((path) =>
        methods.map((method) => ({
          label: `${name}: ${method.toUpperCase()} ${path}`,
          method: method.toUpperCase(),
          url: mount + path.replace(/:[A-Za-z]+/g, SAMPLE_ID),
        })),
      );
    }),
  );
}

async function serve(t: { after(fn: () => void): void }) {
  const app = express();
  app.use(express.json());
  for (const { mount, router } of ROUTERS) app.use(mount, router);
  app.use(createErrorHandler(pino({ enabled: false })));
  const server = app.listen(0);
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  return (method: string, url: string, token?: string) =>
    fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(method === 'GET' || method === 'HEAD' ? {} : { body: '{}' }),
    }).then((response) => response.status);
}

test('every admin route refuses no session with 401 and a buyer with 403', async (t) => {
  const call = await serve(t);
  const routes = adminRoutes();
  assert.ok(
    routes.length >= 77,
    `found only ${routes.length} admin routes; is the route list being read?`,
  );

  const wrong: string[] = [];
  for (const route of routes) {
    const anonymous = await call(route.method, route.url);
    const buyer = await call(route.method, route.url, BUYER_TOKEN);
    if (anonymous !== 401 || buyer !== 403) {
      wrong.push(`${route.label} → no session ${anonymous}, buyer ${buyer}`);
    }
  }

  assert.deepEqual(wrong, [], `admin routes without a working guard:\n${wrong.join('\n')}`);
});

/**
 * Everything the verification team may reach. A closed list: a new admin route
 * stays shut to them until it is written here on purpose.
 */
const VERIFIER_ROUTES = [
  'admin: GET /seller-applications',
  'admin: GET /seller-applications/:id/documents',
  'admin: GET /seller-applications/documents/:documentId/file',
  'admin: POST /seller-applications/:id/review',
  'agent applications: GET /admin',
  'agent applications: GET /admin/:id/documents',
  'agent applications: GET /admin/documents/:documentId/file',
  'agent applications: POST /admin/:id/rera-verified',
  'agent applications: POST /admin/:id/review',
  'services: GET /admin/providers',
  'services: GET /admin/providers/:id/checks',
  'services: GET /admin/providers/:id/checks/:kind/file',
  'services: GET /admin/providers/:id/checks/identity/reference',
  'services: PUT /admin/providers/:id/checks/:kind',
];

test('a verifier gets past the guard on the verification routes and no others', async (t) => {
  const call = await serve(t);
  const open: string[] = [];
  for (const route of adminRoutes()) {
    // Past the guard, a stubbed service answers with something other than 403.
    if ((await call(route.method, route.url, VERIFIER_TOKEN)) !== 403) open.push(route.label);
  }

  assert.deepEqual(open.sort(), [...VERIFIER_ROUTES].sort());
});
