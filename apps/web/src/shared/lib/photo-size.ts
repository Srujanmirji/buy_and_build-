/** A listing, product, project or portfolio picture served by the API; only these have smaller copies. */
const SIZED_PHOTO =
  /^\/v1\/(?:(?:listings|catalogue)\/photos|projects\/media)\/[0-9a-f-]{36}$|^\/v1\/services\/portfolio\/[0-9a-f-]{36}\/image\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/;

/**
 * The address of such a picture at a width the API keeps a WebP copy at: 480 for cards
 * and thumbnails, 1600 for the gallery. Any other image (sample pictures, a link
 * elsewhere, a photo still being uploaded) comes back unchanged.
 */
export function photoAt<T extends string | null | undefined>(url: T, width: 480 | 1600): T {
  // T is string when a URL came in, and a URL is what goes back out.
  return (typeof url === 'string' && SIZED_PHOTO.test(url) ? `${url}?w=${width}` : url) as T;
}

/** Both copies, for `srcset`, so the browser takes the one its screen needs. Undefined for any other image. */
export function photoSrcSet(url: string | null | undefined): string | undefined {
  return url && SIZED_PHOTO.test(url) ? `${url}?w=480 480w, ${url}?w=1600 1600w` : undefined;
}
