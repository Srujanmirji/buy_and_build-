import { afterEach, describe, expect, it, vi } from 'vitest';

import * as categoryPage from '../features/materials/routes/MaterialCategoryPage';
import * as materialPage from '../features/materials/routes/MaterialProductDetailPage';
import * as sellerPage from '../features/materials/routes/SellerShopPage';
import * as builderPage from '../features/properties/routes/BuilderPage';
import * as buildersPage from '../features/properties/routes/BuildersPage';
import * as placePage from '../features/properties/routes/PlacePage';
import * as placesIndex from '../features/properties/routes/PlacesIndexPage';
import * as projectPage from '../features/properties/routes/ProjectDetailPage';
import * as projectsPage from '../features/properties/routes/ProjectsPage';
import * as propertiesPage from '../features/properties/routes/PropertiesPage';
import * as propertyPage from '../features/properties/routes/PropertyDetailPage';
import * as searchPage from '../features/properties/routes/PropertySearchPage';
import * as providerPage from '../features/services/routes/ProviderDetailPage';
import * as sitemap from '../seo/sitemap';

/**
 * The API counts requests per visitor address. A page rendered here asks the
 * API itself, so without the visitor's address every first page view in the
 * country would share one visitor's allowance.
 */
const LOADERS = {
  categoryPage,
  sellerPage,
  materialPage,
  builderPage,
  buildersPage,
  placePage,
  placesIndex,
  projectPage,
  projectsPage,
  propertiesPage,
  propertyPage,
  searchPage,
  providerPage,
  sitemap,
};
const params = {
  // Not in the built-in list, so its loader asks the catalogue.
  categorySlug: 'solar',
  sellerId: '11111111-1111-4111-8111-111111111111',
  productId: 'mat-101',
  slug: 'sai-builders',
  citySlug: 'hubballi',
  projectCode: 'PRJ-1',
  propertySlug: 'PROP-1',
  providerCode: 'SRV-1',
};

/** What each API call the loader made sent on; its own outcome does not matter here. */
async function callsOf(loader: (args: never) => unknown, headers: Record<string, string>) {
  // 404 walks the property page through its "no longer available" read too.
  const fetchMock = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json({ title: 'Not Found', status: 404 }, { status: 404 }));
  const request = new Request('https://buynbuild.app/page', { headers });
  await Promise.resolve(loader({ request, params, context: {} } as never)).catch((): null => null);
  return fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), headers: new Headers(init?.headers) }));
}

afterEach(() => vi.restoreAllMocks());

describe('a page rendered on the server', () => {
  it.each(Object.entries(LOADERS))('%s asks the API as its visitor, and passes on nothing else', async (_name, route) => {
    const calls = await callsOf(route.loader as never, {
      'x-real-ip': '203.0.113.7',
      'x-forwarded-for': '198.51.100.1',
      cookie: 'sid=secret',
    });

    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect([...call.headers], call.url).toEqual([['x-real-ip', '203.0.113.7']]);
  });

  it('claims no address when the visitor came with none', async () => {
    const [call] = await callsOf(propertiesPage.loader as never, {});
    expect(call?.headers.has('x-real-ip')).toBe(false);
  });
});
