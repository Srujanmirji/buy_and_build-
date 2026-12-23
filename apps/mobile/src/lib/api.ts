import { zProblem } from '@buybuild/contracts/schemas';
import { API_BASE_URL, APP_VERSION } from './config';
import { UPLOAD_LIMIT_MS, reachServer } from './network';
import { clearSessionToken, readSessionToken } from './session';
import { noteFailure } from './updateRequired';

/**
 * Every request to the API goes through here.
 *
 * One place decides the base URL, attaches the bearer token, and reads a
 * failure — so none of those is decided again in each screen. The website
 * learned this the slow way: the same eight-line safeParse-and-throw ended up
 * copied into fifteen files before it was pulled into one.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Which app is asking, so the API can turn away a version it no longer supports. */
const APP_HEADERS = { 'X-App-Version': APP_VERSION, 'X-App-Platform': process.env.EXPO_OS ?? '' };

/** The status and body, both inside the time limit: a stalled body is as stuck as a stalled connection. */
function send(path: string, init: RequestInit, limitMs?: number): Promise<{ response: Response; json: unknown }> {
  return reachServer(async (signal) => {
    const response = await fetch(`${API_BASE_URL}${path}`, { ...init, signal });
    const json: unknown = await response.json().catch(() => null);
    return { response, json };
  }, limitMs);
}

/** Forgets a refused token, unless the person has signed in again while the request was out. */
async function forgetRefused(token: string | null): Promise<void> {
  if ((await readSessionToken()) === token) await clearSessionToken();
}

/**
 * The server's own words for a failure.
 *
 * The API answers errors as RFC 9457 problem documents, so `detail` is the
 * sentence written for a person and `title` is the short form. The fallback is
 * for a response that is not one — a proxy's error page, or a body that never
 * arrived.
 */
function problemFrom(json: unknown, status: number, fallback: string): ApiError {
  const parsed = zProblem.safeParse(json);
  const problem = parsed.success
    ? new ApiError(parsed.data.detail ?? parsed.data.title, status, parsed.data.code)
    : new ApiError(fallback, status);
  noteFailure(problem);
  return problem;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Skip the token — used by sign-in itself, which does not have one yet. */
  anonymous?: boolean;
  fallbackError?: string;
  /** Extra request headers, such as an order's Idempotency-Key. */
  headers?: Record<string, string>;
}

export async function apiRequest<T>(
  path: string,
  /** `response` is there for a header the body does not carry, such as X-Total-Count. */
  parse: (json: unknown, response: Response) => T,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    anonymous = false,
    fallbackError = 'Something went wrong.',
    headers: extraHeaders = {},
  } = options;

  const headers: Record<string, string> = { ...extraHeaders, ...APP_HEADERS, Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const token = anonymous ? null : await readSessionToken();
  // The app never uses cookies. See docs/architecture/DECISIONS.md.
  if (token) headers.Authorization = `Bearer ${token}`;

  const { response, json } = await send(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    // A dead session is the one failure worth acting on here rather than
    // leaving to every caller. An unreachable server is not evidence that a
    // session ended, so only a 401 clears it. An anonymous request sent no
    // session: a wrong sign-in code answers 401 too, and must not sign out
    // the app or empty its cache.
    if (response.status === 401 && !anonymous) await forgetRefused(token);

    throw problemFrom(json, response.status, fallbackError);
  }

  return parse(json, response);
}

/**
 * Parses a response with a generated schema, or fails loudly.
 *
 * The app is trusted; the network between is not, and neither is an old app
 * talking to a newer API. Screens should never see a shape nobody checked.
 */
export function parsedWith<T>(schema: { safeParse: (value: unknown) => { success: boolean; data?: T } }) {
  return (json: unknown): T => {
    const result = schema.safeParse(json);
    if (!result.success || result.data === undefined) {
      throw new ApiError('The server returned an unexpected response.', 0);
    }
    return result.data;
  };
}

/**
 * Sends a file as the raw request body, as the API's image uploads expect
 * (no multipart). Same session token and error handling as apiRequest.
 * `parse` reads what the server stored. A video's pieces go by PUT.
 */
export async function apiUpload<T>(
  path: string,
  body: Blob,
  contentType: string,
  fallbackError: string,
  parse: (json: unknown) => T,
  method: 'POST' | 'PUT' = 'POST',
): Promise<T> {
  const token = await readSessionToken();
  const headers: Record<string, string> = { ...APP_HEADERS, Accept: 'application/json', 'Content-Type': contentType };
  if (token) headers.Authorization = `Bearer ${token}`;

  const { response, json } = await send(path, { method, headers, body }, UPLOAD_LIMIT_MS);
  if (response.ok) return parse(json);

  if (response.status === 401) await forgetRefused(token);
  throw problemFrom(json, response.status, fallbackError);
}
