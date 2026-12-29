import { data } from 'react-router';
import { zProblem } from '@buybuild/contracts/schemas';

/**
 * The server's own words for a failure.
 *
 * Every client in this app used to carry its own copy of this — three
 * identical `problemFrom` helpers and seventeen inline repeats of the same
 * safeParse-and-throw, across fifteen files. They all did the same thing, and
 * a change to how failures are read would have had to be made in all of them.
 *
 * The API answers errors as RFC 9457 problem documents, so `detail` is the
 * sentence written for a person. `title` is only the status in words ("Bad
 * Gateway"), so without a detail the caller's sentence says more. The fallback
 * is also for a response that is not a problem document — a proxy's HTML error
 * page.
 */
export function problemMessage(json: unknown, fallback: string): string {
  const parsed = zProblem.safeParse(json);

  return parsed.success ? (parsed.data.detail ?? fallback) : fallback;
}

/**
 * The same, for a caller that has not read the body yet.
 *
 * Both shapes are real: most clients read the body once and use it for the
 * success path too, and a `Response` body cannot be read twice — so a helper
 * that consumes the response cannot serve them.
 */
export async function problemFrom(response: Response, fallback: string): Promise<ApiError> {
  return problemError(response, await response.json().catch(() => null), fallback);
}

/**
 * A failed API call that remembers its HTTP status, so an error page can
 * tell "the service is down" (503) from "this does not exist" (404) from a
 * bug (500). A plain Error would lose that and every failure would read as
 * "something went wrong".
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** The problem's stable code (VIDEO_URL_INVALID…), when the body was a problem document. */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Fired on the window when the server refuses the session itself, so the app
 * can check it and offer sign-in again. An event, not an import: the session
 * store imports API clients, which import this file.
 */
export const SESSION_REFUSED_EVENT = 'buybuild:session-refused';

/** The error to throw for a response that was not ok, once its body is read. */
export function problemError(response: Response, json: unknown, fallback: string): ApiError {
  const parsed = zProblem.safeParse(json);
  const code = parsed.success ? parsed.data.code : undefined;
  if (
    response.status === 401 &&
    (code === 'SESSION_REQUIRED' || code === 'SESSION_INVALID') &&
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(new Event(SESSION_REFUSED_EVENT));
  }
  return new ApiError(response.status, problemMessage(json, fallback), code);
}

/**
 * For a route loader's API call. A server-rendered page hands its error to
 * the browser as message only — React Router rebuilds nothing but built-in
 * error types — so an ApiError's status would be gone by the time the error
 * page hydrates. A `data()` error keeps it.
 */
export async function loaded<T>(pending: Promise<T>): Promise<T> {
  try {
    return await pending;
  } catch (error) {
    if (error instanceof ApiError) throw data(error.message, { status: error.status });
    throw error;
  }
}

/**
 * A success the browser could not read. The server may well have done what
 * was asked (placed an order, say), so a caller must treat this as "we don't
 * know", not as a refusal.
 */
export class UnreadableResponseError extends Error {
  constructor() {
    super('The server returned an unexpected response.');
    this.name = 'UnreadableResponseError';
  }
}
