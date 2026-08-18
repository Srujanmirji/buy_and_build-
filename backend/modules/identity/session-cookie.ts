/** The session cookie name, shared by every route that authenticates. */
export const SESSION_COOKIE = '__Host-bnb_session';

/**
 * Reads the session cookie out of a request's Cookie header.
 *
 * Hand-rolled rather than pulling in cookie-parser: this is the only cookie the
 * API reads, and a dependency that parses a header we already have is not worth
 * the supply-chain surface.
 */
export function readSessionCookie(header: string | undefined): string | undefined {
  if (!header) return undefined;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    return decodeURIComponent(part.slice(separator + 1).trim());
  }

  return undefined;
}
