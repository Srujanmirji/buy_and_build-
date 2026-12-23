/**
 * Where `/v1` is, from wherever the code happens to be running.
 *
 * In the browser it is this origin: the web server forwards `/v1/*` to the API (app/proxy/api-proxy.ts), which
 * keeps the session cookie first-party and `connect-src 'self'` intact. On the
 * server there is no origin to be relative to, so a loader needs the API's own
 * address.
 */
export function apiUrl(path: string): string {
  if (!import.meta.env.SSR) return path;

  const origin =
    process.env.API_ORIGIN ?? (import.meta.env.PROD ? undefined : 'http://localhost:4000');

  if (!origin) {
    throw new Error('API_ORIGIN is not set, so server-side rendering cannot reach the API.');
  }

  return new URL(path, origin).toString();
}

/**
 * The visitor's address, for a loader to send with its own API calls.
 *
 * The API counts requests per address. A loader's call comes from this server,
 * so without this every page rendered here would spend one shared allowance.
 * Railway's edge sets X-Real-IP on the way in, replacing any the visitor sent,
 * and it is the only header passed on (app/proxy/api-proxy.ts trusts it too).
 *
 * It arrives only when API_ORIGIN is the API's private address. Over its
 * public one the edge replaces the header again, with this server's address,
 * and every visitor is counted as one.
 */
export function visitorHeaders(request: Request): Record<string, string> {
  const address = request.headers.get('x-real-ip');
  return address ? { 'x-real-ip': address } : {};
}
