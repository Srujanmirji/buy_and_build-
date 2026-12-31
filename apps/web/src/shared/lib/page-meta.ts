import type { MetaDescriptor } from 'react-router';

/** Any `matches` a route's `meta` is given: the first is the root route. */
type Matches = readonly ({ loaderData?: unknown } | undefined)[] | undefined;

/**
 * The full address of a page, on the origin root.tsx read from the request.
 * `path` is written out by the page, not taken from the address asked for, so
 * /About/, /about?x=1 and a second route to the same page all give one address.
 */
export function pageUrl(matches: Matches, path: string): string | undefined {
  const root = matches?.[0]?.loaderData;
  if (typeof root !== 'object' || root === null || !('origin' in root)) return undefined;
  return new URL(path, String(root.origin)).toString();
}

interface PublicPage {
  title: string;
  description: string;
  /** The page's one address (`pageUrl`, or the loader's own). */
  url: string | undefined;
  /**
   * False for a filtered or empty list: a near-duplicate, so it is kept out of
   * the index and names no address, while its links are still followed.
   */
  isIndexed?: boolean;
}

/** What every public page tells a search engine about itself. */
export function publicPageTags({
  title,
  description,
  url,
  isIndexed = true,
}: PublicPage): MetaDescriptor[] {
  return [
    { title },
    { name: 'description', content: description },
    ...(isIndexed ? [] : [{ name: 'robots', content: 'noindex, follow' }]),
    ...(isIndexed && url ? [{ tagName: 'link', rel: 'canonical', href: url }] : []),
  ];
}
