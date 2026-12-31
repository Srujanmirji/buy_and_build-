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

/** What links from other sites and ads add; none of it changes a page. */
const TRACKING_PARAMETER = /^(utm_\w+|gclid|gbraid|wbraid|fbclid|msclkid)$/;

/** Whether an address asks for a list as it is, with no filter, search or page of its own. */
export function isPlainAddress(search: string): boolean {
  return [...new URLSearchParams(search).keys()].every((name) => TRACKING_PARAMETER.test(name));
}

/** Shown with a shared link to a general page. */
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
  /**
   * The picture of the one thing a page is about. Null when that has no photo:
   * the link then shows no picture, as the site's own would pass for it.
   */
  image?: string | null;
}

/** What every public page tells a search engine, and a chat or site its link is shared in. */
export function publicPageTags({
  title,
  description,
  url,
  isIndexed = true,
  shareTitle = title,
  image = SHARE_IMAGE,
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
    ...(url && image ? [{ property: 'og:image', content: new URL(image, url).toString() }] : []),
    // X reads the title, text and picture from the og: tags above.
    { name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' },
  ];
}
