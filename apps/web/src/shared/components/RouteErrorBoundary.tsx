import { useEffect } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { OFFLINE_MESSAGE, SLOW_MESSAGE, UNANSWERED_MESSAGE } from '../api/api-origin';
import { reportClientError } from '../api/report-error';
import { ErrorState } from './ErrorState';
import { errorKindForStatus, type ErrorKind } from '../lib/error-content';

/**
 * Catches anything thrown while a route renders, loads or acts.
 *
 * Without this, React Router falls back to its own developer-facing screen,
 * which prints the error message and stack to the user — ugly at best, and a
 * leak of internals at worst.
 */
export function RouteErrorBoundary() {
  const error = useRouteError();

  let kind: ErrorKind = 'unknown';
  if (isRouteErrorResponse(error)) {
    kind = errorKindForStatus(error.status);
    // `navigator` exists in Node too, without `onLine`, so this asks for a
  // definite false rather than anything falsy — otherwise every error raised
  // on the server would tell the visitor they are offline.
  } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    // A thrown fetch on a dead connection is an offline problem, not a bug.
    kind = 'offline';
  } else if (
    error instanceof TypeError &&
    // apiFetch's own sentences, and the browser's words for anything else (a page's code not arriving).
    ([OFFLINE_MESSAGE, SLOW_MESSAGE, UNANSWERED_MESSAGE].includes(error.message) ||
      /fetch|network|load failed/i.test(error.message))
  ) {
    kind = 'server_unreachable';
  }

  // Never render the raw message in production: it can carry query fragments,
  // internal paths, or IDs that the user should not see.
  const detail =
    import.meta.env.DEV && error instanceof Error ? error.message : undefined;

  /**
   * Reported only when it is a real fault.
   *
   * A 404 or a dead connection is not a bug, and filling the log with them
   * would bury the crashes worth looking at. `useEffect` rather than during
   * render, because a render that fires a request twice under StrictMode would
   * double-count every failure.
   */
  const isFault = kind === 'unknown' || kind === 'server_error';
  useEffect(() => {
    if (isFault) reportClientError(error);
  }, [error, isFault]);

  return <ErrorState kind={kind} detail={detail} />;
}
