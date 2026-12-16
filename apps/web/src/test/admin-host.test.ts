import { afterEach, describe, expect, it, vi } from 'vitest';
import * as homeRoute from '../app/HomeRoute';
import {
  loader as adminLoader,
  shouldRevalidate as adminShouldRevalidate,
} from '../app/guards/RequireAdminLayout';
import { loader as homeLoader } from '../features/home/routes/HomePage';
import { landingFor } from '../features/auth/routes/AuthPage';
import { adminServicesPath } from '../shared/lib/admin-host';

const ADMIN = 'admin.buynbuild.in';
const MAIN = 'web.example.test';

function args(host: string, path: string) {
  return {
    request: new Request(`https://${host}${path}`, { headers: { host } }),
    params: {},
    context: {},
  } as unknown as Parameters<typeof adminLoader>[0];
}

function statusOf(host: string, path: string): number {
  try {
    adminLoader(args(host, path));
    return 200;
  } catch (thrown) {
    if (thrown instanceof Response) return thrown.status;
    throw thrown;
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('with no admin host configured', () => {
  it.each([
    [MAIN, '/admin', 200],
    [MAIN, '/admin/services', 200],
    [MAIN, '/service-operations', 404],
    [ADMIN, '/admin', 200],
  ])('%s%s answers %i', (host, path, status) => {
    vi.stubEnv('VITE_ADMIN_HOST', '');
    expect(statusOf(host, path)).toBe(status);
  });

  it('keeps the home page at / and the old paths', () => {
    vi.stubEnv('VITE_ADMIN_HOST', '');
    expect(homeLoader(args(ADMIN, '/')).data.isAdminHost).toBe(false);
    expect(landingFor('admin')).toBe('/admin');
    expect(adminServicesPath()).toBe('/admin/services');
  });
});

describe('with the admin host configured', () => {
  it.each([
    [ADMIN, '/service-operations', 200],
    [ADMIN, '/admin', 404],
    [ADMIN, '/admin/services', 404],
    [ADMIN, '/ADMIN', 404],
    [MAIN, '/admin', 404],
    [MAIN, '/admin/services', 404],
    [MAIN, '/service-operations', 404],
  ])('%s%s answers %i', (host, path, status) => {
    vi.stubEnv('VITE_ADMIN_HOST', ADMIN);
    expect(statusOf(host, path)).toBe(status);
  });

  it('serves the console at / on that host, uncached', () => {
    vi.stubEnv('VITE_ADMIN_HOST', ADMIN);
    const answer = homeLoader(args(ADMIN, '/'));
    expect(answer.data.isAdminHost).toBe(true);
    expect(new Headers(answer.init?.headers).get('Cache-Control')).toBe('no-store');
    expect(adminServicesPath()).toBe('/service-operations');
  });

  it('leaves the home page at / on the main host, cached as before', () => {
    vi.stubEnv('VITE_ADMIN_HOST', ADMIN);
    const answer = homeLoader(args(MAIN, '/'));
    expect(answer.data.isAdminHost).toBe(false);
    expect(new Headers(answer.init?.headers).get('Cache-Control')).toContain('s-maxage');
  });

  it.each([
    [ADMIN, '/'],
    [MAIN, '/account'],
  ])('lands an admin signing in on %s at %s', (host, path) => {
    vi.stubEnv('VITE_ADMIN_HOST', ADMIN);
    vi.stubGlobal('location', { host });
    expect(landingFor('admin')).toBe(path);
  });
});

describe('a tab change in the console', () => {
  it.each([
    ['/admin', adminShouldRevalidate],
    ['/', homeRoute.shouldRevalidate],
  ])('at %s does not go back to the server', (path, shouldRevalidate) => {
    const at = (search: string) => new URL(`https://${ADMIN}${path}${search}`);
    const change = { currentUrl: at(''), nextUrl: at('?tab=kyc') };
    expect(shouldRevalidate(change as Parameters<typeof shouldRevalidate>[0])).toBe(false);
  });
});
