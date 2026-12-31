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

/** Shown with a shared link to a page that has no picture of its own. */
const SHARE_IMAGE = '/hd_architectural_villa.jpg';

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
  /** The name on a shared link, where the site's own name is already shown beside it. */
  shareTitle?: string;
  /** The page's own picture, if it has one. */
  image?: string | null;
}

/** What every public page tells a search engine, and a chat or site its link is shared in. */
export function publicPageTags({
  title,
  description,
  url,
  isIndexed = true,
  shareTitle = title,
  image,
}: PublicPage): MetaDescriptor[] {
  return [
    { title },
    { name: 'description', content: description },
    ...(isIndexed ? [] : [{ name: 'robots', content: 'noindex, follow' }]),
    ...(isIndexed && url
      ? [
          { tagName: 'link', rel: 'canonical', href: url },
          { property: 'og:url', content: url },
        ]
      : []),
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: 'Buy N Build' },
    { property: 'og:title', content: shareTitle },
    { property: 'og:description', content: description },
    ...(url
      ? [{ property: 'og:image', content: new URL(image ?? SHARE_IMAGE, url).toString() }]
      : []),
    // X reads the title, text and picture from the og: tags above.
    { name: 'twitter:card', content: 'summary_large_image' },
  ];
}
