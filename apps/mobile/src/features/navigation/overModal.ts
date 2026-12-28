/** The root layout's full-screen pages; the test compares this with the layout. */
export const MODAL_ROUTES: readonly string[] = [
  'auth',
  'checkout',
  'material/[code]/photos',
  'photos/[code]',
  'sell/add-job/[code]',
  'sell/property',
  'sell/service',
  'services/[code]/photo',
];

/**
 * Whether a page was opened over a full-screen one, as a link tapped during
 * sign-in does. The router opens such a page as an iPhone sheet unless told
 * otherwise, which leaves a dark strip of the page beneath above its header.
 */
export function isOverModal(routes: readonly { key: string; name: string }[], key: string): boolean {
  const at = routes.findIndex((route) => route.key === key);
  return routes.slice(0, Math.max(at, 0)).some((route) => MODAL_ROUTES.includes(route.name));
}

/**
 * Whether any full-screen page is open. iOS will not show a sheet drawn above
 * the navigator until it has closed, whatever page is on top of it.
 */
export function isUnderModal(routes: readonly { name: string }[]): boolean {
  return routes.some((route) => MODAL_ROUTES.includes(route.name));
}
