import { publicUrl } from '../shared/lib/public-url';
import type { LoaderFunctionArgs } from 'react-router';

/**
 * What crawlers may read, and where the sitemap is.
 *
 * Everything public is open. Closed: screens that are someone's own (account,
 * admin, checkout, the agent and seller workspaces) and `/properties?...`, a
 * near-infinite set of near-duplicate pages; the city and locality pages are
 * the versions of it that are worth indexing. `/properties/search?...` is not
 * closed here: the page itself says noindex when it is filtered or empty, and a
 * crawler has to be able to read it to see that.
 */
export function loader({ request }: LoaderFunctionArgs) {
  const origin = publicUrl(request).origin;

  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /verify',
    'Disallow: /account',
    'Disallow: /properties/requirements/',
    'Disallow: /checkout',
    'Disallow: /auth',
    'Disallow: /agent/',
    'Disallow: /seller/materials',
    'Disallow: /seller/orders',
    'Disallow: /seller/enquiries',
    'Disallow: /dev-login',
    'Disallow: /error/',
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
