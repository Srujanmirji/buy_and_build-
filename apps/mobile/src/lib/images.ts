/**
 * Turns a catalogue image path into something a phone can load.
 *
 * The catalogue stores site-relative paths — `/ultratech_cement_studio.jpg` —
 * which resolve against the website's own origin and mean nothing here. All
 * twelve seeded SKUs are stored that way, so without this every image in the
 * app is a broken one.
 *
 * The files are served by the website, not the API, so the origin is its own
 * setting rather than the API's base URL. Unset, this returns null and the
 * screen draws its placeholder: no picture is better than a broken one, and
 * far better than a grey box nobody can explain.
 *
 * The real fix is absolute URLs in the database, once there is a decision
 * about where images are hosted and which domain is real.
 */
export function imageUri(path: string | null | undefined, assetBaseUrl: string): string | null {
  if (!path) return null;

  // Already absolute — an object store, a CDN, anything with an origin.
  if (/^https?:\/\//i.test(path)) return path;

  if (assetBaseUrl === '') return null;

  return `${assetBaseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export interface PrivateImage {
  source: string | null;
  headers?: Record<string, string>;
}

/**
 * A photo the API shows only to its owner: a draft's, or a listing that is not
 * live. Nothing is asked for until the session has been read, because a request
 * without it is refused and a refused photo is not tried again. The session goes
 * only to the API itself, never to another host a URL might name.
 */
export function privateImage(
  path: string | null | undefined,
  token: string | null,
  apiBaseUrl: string,
): PrivateImage {
  const source = imageUri(path, apiBaseUrl);
  if (!source?.startsWith(`${apiBaseUrl.replace(/\/+$/, '')}/`)) return { source };
  return token ? { source, headers: { Authorization: `Bearer ${token}` } } : { source: null };
}
