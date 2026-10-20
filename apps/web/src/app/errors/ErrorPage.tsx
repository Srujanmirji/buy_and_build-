import { useEffect, useSyncExternalStore } from 'react';
import { useParams } from 'react-router';
import { ErrorState } from '../../shared/components/ErrorState';
import { ERROR_CONTENT, ERROR_SLUGS, type ErrorKind } from '../../shared/lib/error-content';

function subscribeToConnection(onChange: () => void): () => void {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** True while the device reports no connection. Server-render safe. */
export function useIsOffline(): boolean {
  return useSyncExternalStore(
    subscribeToConnection,
    () => !navigator.onLine,
    () => false,
  );
}

/**
 * Addressable error pages: /error/500, /error/server-busy, /error/offline, and
 * so on. Having a URL for each means support can send someone straight to an
 * explanation, and the states can be reviewed without breaking anything to see
 * them.
 */
export function ErrorPage() {
  const { slug } = useParams();
  const isOffline = useIsOffline();

  const kind: ErrorKind = (slug && ERROR_SLUGS[slug]) || 'unknown';

  // The offline page is the one screen that must not lie: if the connection
  // comes back while it is open, saying "you are offline" is simply wrong.
  const effectiveKind: ErrorKind = kind === 'offline' && !isOffline ? 'unknown' : kind;

  useEffect(() => {
    document.title = `${ERROR_CONTENT[effectiveKind].title} — Buy N Build`;
  }, [effectiveKind]);

  return <ErrorState kind={effectiveKind} />;
}

// Route module: the framework renders the default export for this path.
export default ErrorPage;
