import { publicUrl } from '../shared/lib/public-url';
import { zSitemap } from '@buybuild/contracts/schemas';
import type { LoaderFunctionArgs } from 'react-router';
import { apiUrl } from '../shared/api/api-origin';

/**
 * Every page worth a crawler's time, generated from the database.
 *
 * Listings and place pages come from the API, which applies the same rules the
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

export async function loader({ request }: LoaderFunctionArgs) {
  const origin = publicUrl(request).origin;

  const response = await fetch(apiUrl('/v1/listings/sitemap'));
  const parsed = zSitemap.safeParse(await response.json().catch(() => null));

  // A sitemap that silently drops every listing would read to a crawler as
  // "these pages are gone". Better to fail and be retried.
  if (!response.ok || !parsed.success) {
    throw new Response('Sitemap unavailable', { status: 503 });
  }

  const urls = [
    ...STATIC_PATHS.map((path) => entry(`${origin}${path}`)),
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
  ];

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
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
