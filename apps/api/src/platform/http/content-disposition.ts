/**
 * An `inline` Content-Disposition for a name the uploader chose.
 *
 * `setHeader` throws ERR_INVALID_CHAR on control characters and anything above
 * U+00FF — a Devanagari name, or the narrow no-break space macOS puts in
 * screenshot names — which turned opening that scan into a 500. So: a plain
 * ASCII fallback, plus the real name RFC 5987-encoded for browsers that read it.
 */
export function inlineDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '') || 'document';
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
