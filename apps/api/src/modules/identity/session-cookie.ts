/**
 * The session cookie, and the one place its name and flags are decided.
 *
 * Production uses `__Host-bnb_session`: the prefix is a browser-enforced
 * promise that the cookie is Secure, path=/, and has no Domain, so a
 * subdomain cannot overwrite it. That prefix REQUIRES the Secure flag.
 *
 * Which is why development gets a different cookie. Local dev is served over
 * plain http, and Safari refuses Secure cookies over http even on localhost —
 * Chrome allows it, which is how this survived so long. The result was a
 * browser-specific ghost: sign-in appeared to work, the cookie was silently
 * dropped, every API call came back 401, and the app asked you to sign in
 * again the moment anything re-read the session.
 *
 * So: strict in production, workable in development, and never the other way
 * round. The check is on NODE_ENV rather than a flag someone can set.
 */
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const SESSION_COOKIE = IS_PRODUCTION ? '__Host-bnb_session' : 'bnb_session';

/** The attributes the cookie is set and cleared with; they must match exactly. */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  path: '/' as const,
  sameSite: 'lax' as const,
  secure: IS_PRODUCTION,
};

/**
 * Reads the session cookie out of a request's Cookie header.
 *
 * Hand-rolled rather than pulling in cookie-parser: this is the only cookie the
 * API reads, and a dependency that parses a header we already have is not worth
 * the supply-chain surface.
 *
 * Production reads `__Host-bnb_session` only. An unprefixed `bnb_session` can be
 * planted with `Domain=` from any sibling subdomain, which is exactly what the
 * prefix exists to stop: accepting it would sign a visitor in as whoever planted it.
 *
 * Development also reads the other name, but the one this server sets wins.
 * Taking whichever appeared first in the header let a stale cookie shadow a
 * freshly issued one: sign-in returned 200 and the very next request came back
 * SESSION_INVALID, because the browser was sending both and the dead one was read.
 */
const FALLBACK_COOKIE = IS_PRODUCTION ? undefined : '__Host-bnb_session';

export function readSessionCookie(header: string | undefined): string | undefined {
  if (!header) return undefined;

  const found = new Map<string, string>();
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    if (name === SESSION_COOKIE || name === FALLBACK_COOKIE) {
      try {
        found.set(name, decodeURIComponent(part.slice(separator + 1).trim()));
      } catch {
        // Not a cookie this server set: the same as not having one.
      }
    }
  }

  return found.get(SESSION_COOKIE) ?? (FALLBACK_COOKIE && found.get(FALLBACK_COOKIE));
}

/**
 * The session token for this request, from wherever it came.
 *
 * Browsers send it as an HttpOnly cookie, which is what keeps a script that
 * has gained a foothold from reading it and using it elsewhere. A native app
 * cannot rely on that: cookie persistence across app restarts is inconsistent,
 * and the `__Host-` prefix is a browser rule, so apps send the same token as a
 * bearer credential and keep it in the Keychain.
 *
 * An explicit Authorization header wins over a cookie. A request that carries
 * both is asking with the header; the cookie is what the browser attached on
 * its own.
 */
export function readSessionToken(request: {
  get(name: string): string | undefined;
}): string | undefined {
  const authorization = request.get('authorization');

  if (authorization !== undefined) {
    const [scheme, token] = authorization.split(' ');
    if (scheme?.toLowerCase() === 'bearer' && token) return token;
  }

  return readSessionCookie(request.get('cookie'));
}
