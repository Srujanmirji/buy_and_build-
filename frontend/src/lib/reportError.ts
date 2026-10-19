import type { ClientErrorReport } from '@buybuild/contracts/types';

/**
 * Tells the server a crash happened.
 *
 * `ErrorBoundary` carried a TODO where this belongs, so a production failure
 * was invisible unless a user thought to mention it. This is not Sentry — it is
 * the seam Sentry plugs into, reporting through the API to the log drain that
 * already exists.
 *
 * What is deliberately not sent: the query string, any form values, and the
 * user's id. A stack trace is already a lot of someone's session.
 */
const MAX_MESSAGE = 500;
const MAX_STACK = 4000;

export function reportClientError(error: unknown, componentStack?: string): void {
  const report: ClientErrorReport = {
    message: (error instanceof Error ? error.message : String(error)).slice(0, MAX_MESSAGE),
    // Path only. A query string can carry whatever the user typed into a search
    // box, and a crash report is not the place for it.
    path: window.location.pathname.slice(0, 200),
    ...(error instanceof Error && error.stack ? { stack: error.stack.slice(0, MAX_STACK) } : {}),
    ...(componentStack ? { componentStack: componentStack.slice(0, MAX_STACK) } : {}),
  };

  // Fire and forget. The app is already broken; a failed report must not make
  // it worse, and there is nobody left to show an error about the error.
  try {
    void fetch('/v1/client-errors', {
      body: JSON.stringify(report),
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      method: 'POST',
    }).catch(() => {});
  } catch {
    // Not even fetch is safe to assume during a crash.
  }
}
