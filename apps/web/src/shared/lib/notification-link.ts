/** The same in-app path rule the server stores notification links under. */
const LINK = /^\/[A-Za-z0-9/_-]*$/;

/** Paths written for both clients whose page on the website lives elsewhere. */
const MOVED: Record<string, string> = {
  '/sell/listed': '/account/listings',
  '/sell': '/properties/post',
};

/**
 * Where a notification leads on the website. Links are written once, as paths
 * both the app and the site understand; a few name app screens the site keeps
 * under another address, and an order opens Your orders (the site has no page
 * per order). Anything that is not an in-app path leads nowhere.
 */
export function webLinkFor(link: string | null): string | null {
  if (link === null || !LINK.test(link) || link.startsWith('//')) return null;
  if (link.startsWith('/order/')) return '/account/orders';
  return MOVED[link] ?? link;
}
