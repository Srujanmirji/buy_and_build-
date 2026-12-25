/** A listing or product photo served by the API, as `photo-size.ts` on the website has it: only these have smaller copies. */
const SIZED_PHOTO = /^\/v1\/(listings|catalogue)\/photos\/[0-9a-f-]{36}$/;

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
 *
 * A photo comes as its 1600-wide copy, never the original, which can be many
 * times the size. The API sends the original where there is no such copy.
 */
export function imageUri(path: string | null | undefined, assetBaseUrl: string): string | null {
  if (!path) return null;

  // Already absolute — an object store, a CDN, anything with an origin.
  if (/^https?:\/\//i.test(path)) return path;

  if (assetBaseUrl === '') return null;

  const size = SIZED_PHOTO.test(path) ? '?w=1600' : '';
  return `${assetBaseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}${size}`;
}

/** The 480-wide copy of a photo `imageUri` gave, for a thumbnail. Any other address comes back unchanged. */
export function smallCopy<T extends string | null>(uri: T): T {
  // T is string when an address came in, and an address is what goes back out.
  return (uri?.replace(/\?w=1600$/, '?w=480') ?? uri) as T;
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
