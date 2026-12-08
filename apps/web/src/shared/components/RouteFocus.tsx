import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/**
 * Moves focus to the new page's heading after a client-side navigation.
 *
 * A full page load starts a screen reader at the top of the new page; a
 * client-side one changes the content silently and leaves focus on the link
 * that was clicked, so the reader never hears that the page changed. Focusing
 * the h1 reads its name out. A page without one gets its main landmark.
 *
 * Only a new path counts: a filter or sort that changes the query string
 * keeps focus on the control the person is using. The first render is left
 * alone, since the browser already handled that load.
 */
export function RouteFocus() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;

    const main = document.getElementById('main-content');
    const heading = main?.querySelector<HTMLElement>('h1');
    const target = heading ?? main;
    if (!target) return;

    if (target === heading && !heading.hasAttribute('tabindex'))
      heading.setAttribute('tabindex', '-1');
    // Scroll position is ScrollRestoration's job, so focusing must not move it.
    target.focus({ preventScroll: true });
  }, [pathname]);

  return null;
}
