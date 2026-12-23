import { publicUrl } from '../shared/lib/public-url';
import { zCatalogueSitemap, zSitemap } from '@buybuild/contracts/schemas';
import type { LoaderFunctionArgs } from 'react-router';
import { apiUrl, visitorHeaders } from '../shared/api/api-origin';
import { listBuilders, searchProjects } from '../shared/api/projects.api';

/**
 * Every page worth a crawler's time, generated from the database.
 *
 * Listings, products and place pages come from the API, which applies the same rules the
 * pages do — so nothing listed here answers 404. Static pages are the public
 * ones that render their content on the server.
 */
const STATIC_PATHS = [
  '/',
  '/properties',
  '/properties/in',
  '/materials',
  '/services',
  '/about',
  '/premium',
  '/contact',
  '/support',
  '/privacy',
  '/delete-account',
  '/terms',
];

const XML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

function xml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => XML_ESCAPES[character] ?? character);
}

function entry(location: string, lastModified?: string): string {
  return lastModified
    ? `  <url><loc>${xml(location)}</loc><lastmod>${xml(lastModified)}</lastmod></url>`
    : `  <url><loc>${xml(location)}</loc></url>`;
}

const PAGE_SIZE = 60; // the API's maximum
const MAX_PAGES = 20; // 1,200 projects or builders; past that, split into a sitemap index

/**
 * Published projects and builders, a page at a time. These are extras: if the
 * fetch fails the sitemap still lists everything else, so a project outage
 * does not hide listings from crawlers.
 */
async function collect<T>(page: (offset: number) => Promise<{ items: T[]; total: number }>): Promise<T[]> {
  const found: T[] = [];
  try {
    for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber += 1) {
      const { items, total } = await page(pageNumber * PAGE_SIZE);
      found.push(...items);
      if (items.length === 0 || found.length >= total) break;
    }
  } catch {
    // Keep what was read; a partial list is true, just short.
  }
  return found;
}

/** Every live product, or none if they cannot be read: extras, like projects. */
async function readProducts(headers: HeadersInit) {
  try {
    const response = await fetch(apiUrl('/v1/catalogue/sitemap'), { headers });
    const parsed = zCatalogueSitemap.safeParse(await response.json());
    return response.ok && parsed.success ? parsed.data.products : [];
  } catch {
    return [];
  }
}

/**
 * The most addresses one sitemap file may hold.
 *
 * ponytail: past this the products that changed longest ago are left out;
 * split into a sitemap index when the catalogue gets there.
 */
const MAX_URLS = 50_000;

export async function loader({ request }: LoaderFunctionArgs) {
  const origin = publicUrl(request).origin;
  const headers = visitorHeaders(request);

  const response = await fetch(apiUrl('/v1/listings/sitemap'), { headers });
  const parsed = zSitemap.safeParse(await response.json().catch(() => null));

  // A sitemap that silently drops every listing would read to a crawler as
  // "these pages are gone". Better to fail and be retried.
  if (!response.ok || !parsed.success) {
    throw new Response('Sitemap unavailable', { status: 503 });
  }

  const [projects, builders, products] = await Promise.all([
    collect((offset) => searchProjects({ limit: PAGE_SIZE, offset }, headers)),
    collect((offset) => listBuilders({ limit: PAGE_SIZE, offset }, headers)),
    readProducts(headers),
  ]);

  const urls = [
    ...STATIC_PATHS.map((path) => entry(`${origin}${path}`)),
    // These index pages are noindex when empty, so list them only with content.
    ...(projects.length > 0 ? [entry(`${origin}/properties/projects`)] : []),
    ...(builders.length > 0 ? [entry(`${origin}/properties/builders`)] : []),
    ...parsed.data.places.map((place) =>
      entry(
        place.localitySlug
          ? `${origin}/properties/in/${place.citySlug}/${place.localitySlug}`
          : `${origin}/properties/in/${place.citySlug}`,
        place.updatedAt,
      ),
    ),
    ...parsed.data.listings.map((listing) =>
      entry(`${origin}/properties/${encodeURIComponent(listing.listingCode)}`, listing.updatedAt),
    ),
    ...projects.map((project) => entry(`${origin}/properties/projects/${encodeURIComponent(project.projectCode)}`)),
    ...builders.map((builder) => entry(`${origin}/properties/builders/${encodeURIComponent(builder.slug)}`)),
  ];

  const productUrls = products
    .slice(0, Math.max(0, MAX_URLS - urls.length))
    .map((product) => entry(`${origin}/materials/${encodeURIComponent(product.skuCode)}`, product.updatedAt));

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    ...productUrls,
    '</urlset>',
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
}
