/** A listing or product photo served by the API; only these have smaller copies. */
const SIZED_PHOTO = /^\/v1\/(listings|catalogue)\/photos\/[0-9a-f-]{36}$/;

/**
 * The address of a listing or product photo at a width the API keeps a WebP copy at:
 * 480 for cards and thumbnails, 1600 for the gallery. Any other image (sample
 * pictures, project media, a photo still being uploaded) comes back unchanged.
 */
export function photoAt<T extends string | null | undefined>(url: T, width: 480 | 1600): T {
  // T is string when a URL came in, and a URL is what goes back out.
  return (typeof url === 'string' && SIZED_PHOTO.test(url) ? `${url}?w=${width}` : url) as T;
}
