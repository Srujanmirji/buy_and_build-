import { publicUrl } from '../shared/lib/public-url';
import type { LoaderFunctionArgs } from 'react-router';

/**
 * What crawlers may read, and where the sitemap is.
 *
 * Everything is open but `/properties?...`, a near-infinite set of
 * near-duplicate pages; the city and locality pages are the versions of it that
 * are worth indexing.
 *
 * Pages that are someone's own are left open on purpose. They answer
 * `X-Robots-Tag: noindex` (seo/private-pages.ts), and a crawler only sees that
 * on a page it may read; closed here, the bare address could still be listed.
 * `/properties/search?...` is open for the same reason: the page itself says
 * noindex when it is filtered or empty.
 */
export function loader({ request }: LoaderFunctionArgs) {
  const origin = publicUrl(request).origin;

  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /properties?',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
