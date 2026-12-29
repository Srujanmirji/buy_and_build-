import type { ClientErrorReport } from '@buybuild/contracts/types';
import { OFFLINE_MESSAGE, SLOW_MESSAGE, UNANSWERED_MESSAGE } from './api-origin';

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

/** The same text with the query taken off every address; line and column stay. */
const QUERY = /\?[^\s'"()]*?(?=(?::\d+){0,2}(?:[\s'"()]|$))/g;
const withoutQueries = (text: string) => text.replace(QUERY, '');

export function reportClientError(error: unknown): void {
  // Fire and forget. The app is already broken; a failed report must not make
  // it worse, and there is nobody left to show an error about the error.
  try {
    const report: ClientErrorReport = {
      message: withoutQueries(error instanceof Error ? error.message : String(error)).slice(
        0,
        MAX_MESSAGE,
      ),
      // Path only. A query string can carry whatever the user typed into a search
      // box, and a crash report is not the place for it.
      path: window.location.pathname.slice(0, 200),
      ...(error instanceof Error && error.stack
        ? { stack: withoutQueries(error.stack).slice(0, MAX_STACK) }
        : {}),
    };

    const version = import.meta.env.VITE_WEB_VERSION;

    // eslint-disable-next-line no-restricted-globals -- a keepalive beacon that nobody waits for
    void fetch('/v1/client-errors', {
      body: JSON.stringify(report),
      headers: {
        'Content-Type': 'application/json',
        ...(version ? { 'X-Web-Version': version } : {}),
      },
      keepalive: true,
      method: 'POST',
    }).catch(() => {});
  } catch {
    // Not even fetch is safe to assume during a crash.
  }
}

/** Errors no page boundary sees, reported at most a few times per page load. */
const MAX_OUTSIDE_REPORTS = 3;

export function watchWindowErrors(target: Pick<Window, 'addEventListener'> = window): void {
  let sent = 0;
  const report = (error: unknown) => {
    if (sent >= MAX_OUTSIDE_REPORTS || !(error instanceof Error)) return;
    // Cancelled and dropped requests are not faults.
    if (error.name === 'AbortError') return;
    if (
      error instanceof TypeError &&
      ([OFFLINE_MESSAGE, SLOW_MESSAGE, UNANSWERED_MESSAGE].includes(error.message) ||
        /fetch|network|load failed/i.test(error.message))
    )
      return;
    // Only this site's own code: not browser extensions or other sites' scripts.
    const stack = error.stack ?? '';
    if (!stack.includes(window.location.origin) || stack.includes('extension://')) return;
    sent += 1;
    reportClientError(error);
  };
  target.addEventListener('error', (event) => report((event as ErrorEvent).error));
  target.addEventListener('unhandledrejection', (event) =>
    report((event as PromiseRejectionEvent).reason),
  );
}
