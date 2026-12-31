import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigation } from 'react-router';

/** A quicker page change than this needs no sign. */
const SHOW_AFTER_MS = 200;

/** The page a plain click would leave for, if it is one of ours. */
function pageBehind(event: MouseEvent): URL | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) return null;
  if (link.target && link.target !== '_self') return null;
  const url = new URL(link.href);
  if (url.origin !== window.location.origin) return null;
  // A jump within the page, such as the skip link, needs no connection.
  const isSamePage = url.pathname === window.location.pathname && url.search === window.location.search;
  return isSamePage && url.hash ? null : url;
}

/**
 * What a visitor is told while the router changes page: a thin bar when the next
 * page is slow, and, without a connection, why a link did nothing. The router
 * reloads the whole website when it cannot fetch a page's code, so offline the
 * click has to be stopped before it reaches it.
 */
export function NavigationStatus() {
  const { state, location } = useNavigation();
  const isBusy = state !== 'idle';
  const [isSlow, setIsSlow] = useState(false);
  /** Where the offline message goes: an open dialog covers the page and makes it inert. */
  const [offlineIn, setOfflineIn] = useState<Element | null>(null);

  useEffect(() => {
    if (!isBusy) return;
    const timer = setTimeout(() => setIsSlow(true), SHOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isBusy]);

  // A page change that did start makes the offline message stale.
  useEffect(() => {
    if (location) setOfflineIn(null);
  }, [location]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (navigator.onLine !== false || !pageBehind(event)) return;
      event.preventDefault();
      const dialog = (event.target as Element).closest('dialog[open]');
      // A menu that closes on the tap must not take the answer with it.
      dialog?.addEventListener(
        'close',
        () => setOfflineIn((current) => (current === dialog ? document.body : current)),
        { once: true },
      );
      setOfflineIn(dialog ?? document.body);
    };
    const onOnline = () => setOfflineIn(null);
    // Capture, so this runs before the router's own click handler.
    window.addEventListener('click', onClick, true);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  return (
    <>
      {isSlow && (
        <div aria-hidden="true" className="fixed inset-x-0 top-0 z-[60] h-1 bg-primary-container motion-safe:animate-pulse" />
      )}
      {/*
        The region stays on the page, so its text is announced when it arrives.
        Not role="status": the pages' own result messages are the ones with that.
      */}
      <span aria-live="polite" aria-atomic="true" className="sr-only">
        {isSlow ? 'Loading page…' : ''}
      </span>
      {offlineIn &&
        createPortal(
          // Below the header, whichever one the page has, so its buttons stay in reach.
          <p
            role="alert"
            className="fixed inset-x-4 top-24 z-[60] mx-auto max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 text-center text-sm font-bold text-on-surface shadow-card-hover"
          >
            You seem to be offline. Check your connection and try again.
          </p>,
          offlineIn,
        )}
    </>
  );
}
