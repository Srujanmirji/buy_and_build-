import { isRouteErrorResponse, useRouteError } from 'react-router';
import { ErrorState } from './ErrorState';
import { errorKindForStatus, type ErrorKind } from './errorContent';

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
  } else if (!navigator.onLine) {
    // A thrown fetch on a dead connection is an offline problem, not a bug.
    kind = 'offline';
  } else if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
    kind = 'server_unreachable';
  }

  // Never render the raw message in production: it can carry query fragments,
  // internal paths, or IDs that the user should not see.
  const detail =
    import.meta.env.DEV && error instanceof Error ? error.message : undefined;

  return <ErrorState kind={kind} detail={detail} />;
}
