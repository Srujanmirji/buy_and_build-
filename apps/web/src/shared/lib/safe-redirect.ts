const BASE = 'https://same.origin.invalid';

/**
 * A `?redirect=` value as an in-app path, or null.
 *
 * "Starts with / but not //" is not enough: `/\evil.com` and `/%09/evil.com`
 * are normalised by the browser into another origin, and history.replaceState
 * then throws a SecurityError instead of navigating. Backslashes and control
 * characters are refused, decoded or not, and what is left must resolve to
 * this origin.
 */
export function safeRedirect(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw + decoded) || decoded.startsWith('//')) return null;

  const url = new URL(raw, BASE);
  if (url.origin !== BASE) return null;

  // Dot segments are resolved above, so `/.//evil.com` comes out as
  // `//evil.com` — same origin here, another site once the router uses it.
  const path = url.pathname + url.search + url.hash;
  return /^\/(?![/\\])/.test(path) ? path : null;
}
