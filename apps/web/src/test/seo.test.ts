import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { matchRoutes, type RouteObject } from 'react-router';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import { isPrivatePage, PRIVATE_ROUTES } from '../seo/private-pages';
import * as robots from '../seo/robots';
import * as sitemap from '../seo/sitemap';
import * as detailPage from '../features/properties/routes/PropertyDetailPage';
import * as placePage from '../features/properties/routes/PlacePage';
import * as homePage from '../features/home/routes/HomePage';
import * as sellerPage from '../features/seller/routes/SellerPage';
import * as root from '../root';
import routes from '../routes';

/**
 * What crawlers are told: what they may read, every page worth reading, and
 * the trail each page sits in.
 */
const request = (url: string) => new Request(url);

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('links shared in a chat', () => {
  it('shows a picture for the home page, at a full address', () => {
    const tags = homePage.meta({
      data: { isAdminHost: false, canonicalUrl: 'https://buynbuild.app/' },
    } as never) as Array<{ property?: string; content?: string }>;

    expect(tags.find((tag) => tag.property === 'og:image')?.content).toBe(
      'https://buynbuild.app/hd_architectural_villa.jpg',
    );
  });

  it('says what the seller page is before any script runs', () => {
    const tags = sellerPage.meta({} as never) as Array<{ title?: string; name?: string; content?: string }>;

    expect(tags.find((tag) => tag.title)?.title).toBe('Seller & Provider Hub — Buy N Build');
    expect(tags.find((tag) => tag.name === 'description')?.content).toMatch(/sell/i);
  });
});

describe('robots.txt', () => {
  it('leaves private screens readable, so their noindex is seen, and points at the sitemap', async () => {
    const response = robots.loader({ request: request('https://buynbuild.app/robots.txt') } as never);
    const body = await response.text();

    expect(response.headers.get('Content-Type')).toMatch(/text\/plain/);
    expect(body).toContain('Allow: /');
    // The filtered search is endless near-duplicates; place pages replace it.
    expect(body.match(/^Disallow: .*$/gm)).toEqual(['Disallow: /properties?']);
    expect(body).toContain('Sitemap: https://buynbuild.app/sitemap.xml');
  });
});

describe('pages that are someone’s own', () => {
  type Entry = { id?: string; path?: string; index?: boolean; file: string; children?: Entry[] };
  /** The route table with the ids the framework gives it. */
  const withIds = (entries: Entry[]): RouteObject[] =>
    entries.map(
      ({ id, path, index, file, children }) =>
        ({
          id: id ?? file.replace(/\.tsx?$/, ''),
          path,
          index,
          children: children && withIds(children),
        }) as RouteObject,
    );
  const table = withIds(routes as Entry[]);
  const isPrivate = (address: string) =>
    isPrivatePage((matchRoutes(table, address) ?? []) as { route: { id: string } }[]);

  it.each([
    '/account',
    '/account/profile',
    '/Account/Orders/',
    '/admin',
    '/admin/services',
    '/service-operations',
    '/verify',
    '/auth',
    '/checkout',
    '/seller/materials',
    '/seller/orders',
    '/seller/earnings',
    '/seller/enquiries',
    '/agent/login',
    '/agent/onboarding',
    '/agent/onboarding/details',
    '/agent/application-status',
    '/agent/application-submitted',
    '/agent/dashboard',
    '/agent/projects/new',
    '/services/workspace',
    '/services/request',
    '/services/experts/PRO-1/book',
    '/properties/requirements/mine',
    '/error/500',
  ])('%s asks not to be listed', (address) => {
    expect(isPrivate(address)).toBe(true);
  });

  it.each([
    '/',
    '/properties',
    '/properties/PROP-2026-000001',
    '/materials/sellers/shop-1',
    '/materials/category/cement',
    '/services/experts/PRO-1',
    '/services/list-your-business',
    '/services/become-a-provider',
    '/seller',
    '/agent',
    '/premium',
  ])('%s is left as it is', (address) => {
    expect(isPrivate(address)).toBe(false);
  });

  it('names only routes that exist', () => {
    const ids = (entries: RouteObject[]): string[] =>
      entries.flatMap((entry) => [entry.id!, ...ids(entry.children ?? [])]);

    expect([...PRIVATE_ROUTES].filter((id) => !ids(table).includes(id))).toEqual([]);
  });
});

describe('behind a proxy that ends TLS', () => {
  const via = (proto?: string) =>
    robots.loader({
      request: new Request('http://buynbuild.app/robots.txt', {
        headers: proto ? { 'X-Forwarded-Proto': proto } : {},
      }),
    } as never).text();

  it.each(['https', 'https,http', ' HTTPS '])('gives https addresses when the proxy says %j', async (proto) => {
    expect(await via(proto)).toContain('Sitemap: https://buynbuild.app/sitemap.xml');
  });

  it.each([undefined, 'http', 'javascript'])('keeps http when the proxy says %j', async (proto) => {
    expect(await via(proto)).toContain('Sitemap: http://buynbuild.app/sitemap.xml');
  });
});

describe('sitemap.xml', () => {
  function serve(body: unknown, status = 200) {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
    );
  }

  it('lists static pages, place pages and listings, with when each changed', async () => {
    serve({
      listings: [{ listingCode: 'PROP-2026-000001', updatedAt: '2026-10-19T10:00:00.000Z' }],
      places: [
        { citySlug: 'hubballi', localitySlug: null, updatedAt: '2026-10-19T09:00:00.000Z' },
        { citySlug: 'hubballi', localitySlug: 'vidyanagar', updatedAt: '2026-10-18T09:00:00.000Z' },
      ],
    });

    const response = await sitemap.loader({
      request: request('https://buynbuild.app/sitemap.xml'),
    } as never);
    const body = await response.text();

    expect(response.headers.get('Content-Type')).toMatch(/application\/xml/);
    expect(body).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect(body).toContain('<loc>https://buynbuild.app/</loc>');
    expect(body).toContain('<loc>https://buynbuild.app/properties/in</loc>');
    expect(body).toContain('<loc>https://buynbuild.app/properties/in/hubballi</loc>');
    expect(body).toContain('<loc>https://buynbuild.app/properties/in/hubballi/vidyanagar</loc>');
    expect(body).toContain(
      '<url><loc>https://buynbuild.app/properties/PROP-2026-000001</loc><lastmod>2026-10-19T10:00:00.000Z</lastmod></url>',
    );
    // Private screens are not advertised.
    expect(body).not.toContain('/admin');
    expect(body).not.toContain('/account');
  });

  it('leaves out the city list until it has a city', async () => {
    serve({ listings: [], places: [] });
    const response = await sitemap.loader({
      request: request('https://buynbuild.app/sitemap.xml'),
    } as never);

    expect(await response.text()).not.toContain('/properties/in');
  });

  describe('projects and builders', () => {
    const sitemapBody = {
      listings: [{ listingCode: 'PROP-2026-000001', updatedAt: '2026-10-19T10:00:00.000Z' }],
      places: [],
    };
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    const project = (projectCode: string) => ({
      projectCode,
      name: 'Sai Heights',
      constructionStatus: 'under_construction',
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      bedrooms: [2, 3],
      builderName: 'Sai Builders',
      builderSlug: 'sai-builders',
      isReraVerified: false,
    });
    const builder = (slug: string) => ({
      id: '8f14e45f-ceea-467a-9575-0a2f1e3a9c11',
      slug,
      name: 'Sai Builders',
      description: '',
      isVerified: false,
      projectCount: 1,
      cities: ['Hubballi'],
    });
    const run = async () =>
      (
        await sitemap.loader({ request: request('https://buynbuild.app/sitemap.xml') } as never)
      ).text();

    function serveAll(projects: () => Response, builders: () => Response) {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/v1/projects/search')) return projects();
        if (url.includes('/v1/projects/builders')) return builders();
        return json(sitemapBody);
      });
    }

    it('lists the projects index, published projects and builders', async () => {
      serveAll(
        () => json({ items: [project('PRJ-2026-000001'), project('PRJ-2026-000002')], total: 2 }),
        () => json({ items: [builder('sai-builders')], total: 1 }),
      );
      const body = await run();

      expect(body).toContain('<loc>https://buynbuild.app/properties/projects</loc>');
      expect(body).toContain(
        '<loc>https://buynbuild.app/properties/projects/PRJ-2026-000001</loc>',
      );
      expect(body).toContain(
        '<loc>https://buynbuild.app/properties/projects/PRJ-2026-000002</loc>',
      );
      expect(body).toContain('<loc>https://buynbuild.app/properties/builders/sai-builders</loc>');
      expect(body).toContain('<loc>https://buynbuild.app/properties/builders</loc>');
      expect(body).toContain('/properties/PROP-2026-000001');
    });

    it('reads every page of projects', async () => {
      const offsets: string[] = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = new URL(String(input), 'https://api.test');
        if (url.pathname === '/v1/projects/search') {
          offsets.push(url.searchParams.get('offset') ?? '');
          const offset = Number(url.searchParams.get('offset'));
          return json({ items: [project(offset === 0 ? 'PRJ-A' : 'PRJ-B')], total: 2 });
        }
        if (url.pathname === '/v1/projects/builders') return json({ items: [], total: 0 });
        return json(sitemapBody);
      });
      const body = await run();

      expect(offsets).toEqual(['0', '60']);
      expect(body).toContain('/properties/projects/PRJ-A');
      expect(body).toContain('/properties/projects/PRJ-B');
    });

    it('still renders, with no project entries, when both fetches fail or come back empty', async () => {
      for (const respond of [
        () => json({ error: 'down' }, 500),
        () => json({ items: [], total: 0 }),
      ]) {
        serveAll(respond, respond);
        const body = await run();

        expect(body).toMatch(/<\/urlset>\n$/);
        expect(body).not.toMatch(/\/properties\/projects\/|\/properties\/builders\//);
        // Both index pages are noindex when empty, so they must not be submitted.
        expect(body).not.toContain('/properties/projects</loc>');
        expect(body).not.toContain('/properties/builders</loc>');
        expect(body).toContain('/properties/PROP-2026-000001');
      }
    });

    it('escapes a project code that would break the XML', async () => {
      serveAll(
        () => json({ items: [project('A&B<1>')], total: 1 }),
        () => json({ items: [], total: 0 }),
      );
      const body = await run();

      expect(body).not.toContain('A&B');
      expect(body).toContain('A%26B%3C1%3E');
    });
  });

  describe('products', () => {
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    const run = async (products: Response) => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes('/v1/catalogue/sitemap')) return products;
        if (url.includes('/v1/projects/')) return json({ items: [], total: 0 });
        return json({ listings: [{ listingCode: 'PROP-1', updatedAt: '2026-10-19T10:00:00.000Z' }], places: [] });
      });
      return (await sitemap.loader({ request: request('https://buynbuild.app/sitemap.xml') } as never)).text();
    };

    it('lists every product page, with when it changed', async () => {
      const body = await run(json({ products: [{ skuCode: 'mat-101', updatedAt: '2026-12-01T10:00:00.000Z' }] }));
      expect(body).toContain(
        '<url><loc>https://buynbuild.app/materials/mat-101</loc><lastmod>2026-12-01T10:00:00.000Z</lastmod></url>',
      );
    });

    it('still lists everything else when the products cannot be read', async () => {
      const body = await run(json({ error: 'down' }, 500));
      expect(body).toContain('/properties/PROP-1');
      expect(body).not.toContain('/materials/');
    });

    it('never goes past the 50,000 addresses one sitemap may hold', async () => {
      const updatedAt = '2026-12-01T10:00:00.000Z';
      const body = await run(
        json({ products: Array.from({ length: 50_000 }, (_, index) => ({ skuCode: `mat-${index}`, updatedAt })) }),
      );
      expect(body.match(/<loc>/g)).toHaveLength(50_000);
      expect(body).toContain('/properties/PROP-1');
    });
  });

  describe('category pages', () => {
    const run = async (facets: () => Response) => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
        String(input).includes('/v1/catalogue/facets')
          ? facets()
          : Response.json({ listings: [], places: [] }),
      );
      return (
        await sitemap.loader({ request: request('https://buynbuild.app/sitemap.xml') } as never)
      ).text();
    };
    const facet = (slug: string, count: number) => ({ slug, name: slug, count });

    it('lists each materials category that has products', async () => {
      const body = await run(() =>
        Response.json({
          categories: [facet('cement', 12), facet('solar', 3), facet('safety', 0)],
          brands: [],
          sellers: [],
        }),
      );

      expect(body).toContain('<loc>https://buynbuild.app/materials/category/cement</loc>');
      expect(body).toContain('<loc>https://buynbuild.app/materials/category/solar</loc>');
      expect(body).not.toContain('/materials/category/safety');
    });

    it('lists the services groups that have a page, even when the categories cannot be read', async () => {
      const body = await run(() => Response.json({ title: 'down' }, { status: 503 }));

      expect(body).toContain(
        '<loc>https://buynbuild.app/services/build-and-repair/construction-workers</loc>',
      );
      expect(body).not.toContain('serviceFilter');
      expect(body).not.toContain('/materials/category/');
    });
  });

  it('answers 503 rather than an empty sitemap when the API is down', async () => {
    // An empty sitemap reads to a crawler as "these pages are gone".
    serve({ error: 'down' }, 500);

    const thrown = await sitemap
      .loader({ request: request('https://buynbuild.app/sitemap.xml') } as never)
      .catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(503);
  });
});

type Descriptor = Record<string, unknown> & {
  'script:ld+json'?: { '@type': string; itemListElement: Array<{ position: number; name: string; item: string }> };
};

function trail(tags: Descriptor[]) {
  const block = tags.find((tag) => tag['script:ld+json'])?.['script:ld+json'];
  return block?.itemListElement.map((item) => [item.position, item.name, item.item]);
}

describe('breadcrumbs', () => {
  it('put a listing under Properties', () => {
    const listing = {
      listingCode: 'PROP-2026-000001',
      title: '3 BHK near Gokul Road',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Gokul Road',
      city: 'Hubballi',
    } as PublicListing;

    const tags = detailPage.meta({
      data: { listing, canonicalUrl: 'https://buynbuild.app/properties/PROP-2026-000001' },
    } as never) as Descriptor[];

    expect(trail(tags)).toEqual([
      [1, 'Buy N Build', 'https://buynbuild.app/'],
      [2, 'Properties', 'https://buynbuild.app/properties'],
      [3, '3 BHK near Gokul Road', 'https://buynbuild.app/properties/PROP-2026-000001'],
    ]);
  });

  it('add property structured data to a published listing only', () => {
    const base = {
      listingCode: 'PROP-2026-000001',
      title: '3 BHK near Gokul Road',
      purpose: 'sale',
      propertyType: 'apartment',
      localityPublic: 'Gokul Road',
      city: 'Hubballi',
      state: 'Karnataka',
      salePricePaise: 5_000_000,
      publishedAt: '2026-12-01T10:00:00.000Z',
    };
    const canonicalUrl = 'https://buynbuild.app/properties/PROP-2026-000001';
    const types = (listing: object) =>
      (detailPage.meta({ data: { listing, canonicalUrl } } as never) as Descriptor[])
        .map((tag) => (tag['script:ld+json'] as unknown as { '@type'?: string } | undefined)?.['@type'])
        .filter(Boolean);

    expect(types({ ...base, isAvailable: true })).toEqual(['BreadcrumbList', 'RealEstateListing']);
    expect(types({ ...base, isAvailable: false })).toEqual(['BreadcrumbList']);
  });

  it('put a locality under its city', () => {
    const place = {
      city: 'Hubballi',
      citySlug: 'hubballi',
      locality: 'Vidyanagar',
      localitySlug: 'vidyanagar',
      total: 4,
      saleCount: 4,
      rentCount: 0,
      medianPricePerSqftPaise: null,
      medianMonthlyRentPaise: null,
      listings: [],
      localities: [],
    } as PlaceSummary;

    const tags = placePage.meta({
      data: { place, canonicalUrl: 'https://buynbuild.app/properties/in/hubballi/vidyanagar' },
    } as never) as Descriptor[];

    expect(trail(tags)).toEqual([
      [1, 'Buy N Build', 'https://buynbuild.app/'],
      [2, 'Property by city', 'https://buynbuild.app/properties/in'],
      [3, 'Hubballi', 'https://buynbuild.app/properties/in/hubballi'],
      [4, 'Vidyanagar', 'https://buynbuild.app/properties/in/hubballi/vidyanagar'],
    ]);
  });

  it('end a city page at the city', () => {
    const place = {
      city: 'Hubballi',
      citySlug: 'hubballi',
      locality: null,
      localitySlug: null,
      total: 8,
      saleCount: 8,
      rentCount: 0,
      medianPricePerSqftPaise: null,
      medianMonthlyRentPaise: null,
      listings: [],
      localities: [],
    } as PlaceSummary;

    const tags = placePage.meta({
      data: { place, canonicalUrl: 'https://buynbuild.app/properties/in/hubballi' },
    } as never) as Descriptor[];

    expect(trail(tags)?.map(([, name]) => name)).toEqual([
      'Buy N Build',
      'Property by city',
      'Hubballi',
    ]);
  });
});

describe('a product page', () => {
  const load = async (imageUrl: string | null) => {
    const { loader, meta } = await import('../features/materials/routes/MaterialProductDetailPage');
    const sku = {
      id: '8f14e45f-ceea-467a-9575-0a2f1e3a9c11',
      offerId: null,
      skuCode: 'mat-101',
      name: 'OPC 53 Cement',
      category: 'cement',
      categoryName: 'Cement',
      brand: 'ultratech',
      brandName: 'UltraTech',
      specification: '',
      pricePaise: null,
      unit: 'bag',
      gstRateBp: 1800,
      inStock: null,
      minOrderQty: null,
      isQrVerified: false,
      ratingCount: 0,
      imageUrl,
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([sku]));
    const data = await loader({
      request: request('https://buynbuild.app/materials/mat-101?utm_source=whatsapp'),
      params: { productId: 'mat-101' },
    } as never);
    return meta({ data } as never) as { rel?: string; href?: string; property?: string; content?: string }[];
  };

  it('has one address and a picture for a shared link', async () => {
    const tags = await load('/v1/catalogue/photos/8f14e45f-ceea-467a-9575-0a2f1e3a9c11');
    const og = (name: string) => tags.find((tag) => tag.property === `og:${name}`)?.content;

    expect(tags.find((tag) => tag.rel === 'canonical')?.href).toBe('https://buynbuild.app/materials/mat-101');
    expect(og('url')).toBe('https://buynbuild.app/materials/mat-101');
    expect(og('title')).toBe('OPC 53 Cement');
    expect(og('image')).toBe('https://buynbuild.app/v1/catalogue/photos/8f14e45f-ceea-467a-9575-0a2f1e3a9c11');
  });

  it('claims no picture when the product has none', async () => {
    const tags = await load(null);

    expect(tags.some((tag) => tag.property === 'og:image')).toBe(false);
    expect(tags).toContainEqual({ name: 'twitter:card', content: 'summary' });
  });
});

describe('the site’s icon', () => {
  const inPublic = (path: string) => readFileSync(join(process.cwd(), 'public', path));

  it('is at /favicon.ico, where browsers and crawlers look without being told', () => {
    // An .ico file starts 00 00 01 00, then how many pictures it holds.
    expect([...inPublic('favicon.ico').subarray(0, 6)]).toEqual([0, 0, 1, 0, 1, 0]);
  });

  it('is named by a manifest whose files exist, and which opens the site in the browser', () => {
    const href = root.links().find((link) => 'rel' in link && link.rel === 'manifest');
    expect(href).toEqual({ rel: 'manifest', href: '/site.webmanifest' });

    const manifest = JSON.parse(inPublic('site.webmanifest').toString()) as {
      display: string;
      icons: { src: string }[];
    };
    expect(manifest.display).toBe('browser');
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) expect(inPublic(icon.src).length).toBeGreaterThan(0);
  });
});
