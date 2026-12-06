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
