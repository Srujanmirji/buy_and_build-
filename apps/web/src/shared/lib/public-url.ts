/**
 * The address the visitor asked for. TLS ends at the host's proxy, so
 * `request.url` says http on an https site, and canonical links and the
 * sitemap would send crawlers to http. Only ever upgrades to https.
 */
export function publicUrl(request: Request): URL {
  const url = new URL(request.url);
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (proto === 'https') url.protocol = 'https:';
  return url;
}
