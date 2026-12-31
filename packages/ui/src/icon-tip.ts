/**
 * Shows an icon-only button's `data-tip` under it on hover and on keyboard
 * focus, which the browser's own `title` does not. The button keeps its
 * `aria-label`, and needs `relative` unless it is already positioned.
 */
export const ICON_TIP =
  'after:pointer-events-none after:absolute after:right-0 after:top-full after:z-20 after:mt-1 after:hidden after:whitespace-nowrap after:rounded-lg after:bg-slate-900 after:px-2 after:py-1 after:text-xs after:font-bold after:leading-4 after:text-white after:content-[attr(data-tip)] [@media(hover:hover)]:hover:after:block focus-visible:after:block';
