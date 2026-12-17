import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import * as robots from '../seo/robots';
import * as sitemap from '../seo/sitemap';
import * as detailPage from '../features/properties/routes/PropertyDetailPage';
import * as placePage from '../features/properties/routes/PlacePage';

/**
 * What crawlers are told: what they may read, every page worth reading, and
 * the trail each page sits in.
 */
const request = (url: string) => new Request(url);

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('robots.txt', () => {
  it('opens the public site, closes private screens, and points at the sitemap', async () => {
    const response = robots.loader({ request: request('https://buynbuild.app/robots.txt') } as never);
    const body = await response.text();

    expect(response.headers.get('Content-Type')).toMatch(/text\/plain/);
    expect(body).toContain('Allow: /');
    for (const closed of ['/admin', '/account', '/checkout', '/agent/']) {
      expect(body).toContain(`Disallow: ${closed}`);
    }
    // The filtered search is endless near-duplicates; place pages replace it.
    expect(body).toContain('Disallow: /properties?');
    expect(body).toContain('Sitemap: https://buynbuild.app/sitemap.xml');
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
    expect(body).toContain('<loc>https://buynbuild.app/properties/in/hubballi</loc>');
    expect(body).toContain('<loc>https://buynbuild.app/properties/in/hubballi/vidyanagar</loc>');
    expect(body).toContain(
      '<url><loc>https://buynbuild.app/properties/PROP-2026-000001</loc><lastmod>2026-10-19T10:00:00.000Z</lastmod></url>',
    );
    // Private screens are not advertised.
    expect(body).not.toContain('/admin');
    expect(body).not.toContain('/account');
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
