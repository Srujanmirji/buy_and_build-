import { zProblem } from '@buybuild/contracts/schemas';
import { API_BASE_URL, APP_VERSION } from './config';
import { UPLOAD_LIMIT_MS, WRITE_LIMIT_MS, reachServer } from './network';
import { readableList } from './readableList';
import { reportError } from './reportError';
import { clearRefusedToken, readSessionToken } from './session';
import { endsSession } from './sessionCheck';
import { progressFetch, stopIfCancelled, type UploadOptions } from './upload';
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
function send(
  path: string,
  init: RequestInit,
  limitMs?: number,
  transport: (url: string, init: RequestInit) => Promise<Response> = fetch,
  cancel?: AbortSignal,
): Promise<{ response: Response; json: unknown }> {
  return reachServer(async (signal) => {
    const response = await transport(`${API_BASE_URL}${path}`, { ...init, signal });
    const json: unknown = await response.json().catch(() => null);
    return { response, json };
  }, limitMs, cancel);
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
  /** For a request the server needs longer than usual to answer. */
  limitMs?: number;
  /** React Query's signal, so an older search is dropped when a newer one is asked. */
  signal?: AbortSignal;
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
    limitMs = method === 'GET' ? undefined : WRITE_LIMIT_MS,
    signal,
  } = options;

  const headers: Record<string, string> = { ...extraHeaders, ...APP_HEADERS, Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const token = anonymous ? null : await readSessionToken();
  // The app never uses cookies. See docs/architecture/DECISIONS.md.
  if (token) headers.Authorization = `Bearer ${token}`;

  const { response, json } = await send(
    path,
    { method, headers, body: body === undefined ? undefined : JSON.stringify(body) },
    limitMs,
    undefined,
    signal,
  );

  if (!response.ok) {
    // A dead session is the one failure worth acting on here rather than
    // leaving to every caller. An unreachable server is not evidence that a
    // session ended, and neither is a wrong code (see endsSession). An
    // anonymous request sent no session, so it never clears one.
    const problem = problemFrom(json, response.status, fallbackError);
    if (!anonymous && endsSession(problem.status, problem.code)) await clearRefusedToken(token);

    throw problem;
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
 * As `parsedWith`, for a public list: an entry this app is too old to read is
 * left out and reported, and the rest still show. `received` counts what the
 * server sent, which is where the next page starts. Never for a person's own
 * things, where a missing entry could be saved over.
 */
export function parsedList<T>(schema: Parameters<typeof readableList<T>>[0]) {
  return (json: unknown): T & { received: number } => {
    const list = readableList(schema, json);
    if (!list) throw new ApiError('The server returned an unexpected response.', 0);
    if (list.dropped > 0) reportError(new Error(`Could not read ${list.dropped} of ${list.received} in a list`));
    return { ...list.data, received: list.received };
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
  /** Extra request headers, for what goes with a file but not in its address. */
  extraHeaders: Record<string, string> = {},
  upload: UploadOptions = {},
): Promise<T> {
  const token = await readSessionToken();
  const headers: Record<string, string> = { ...extraHeaders, ...APP_HEADERS, Accept: 'application/json', 'Content-Type': contentType };
  if (token) headers.Authorization = `Bearer ${token}`;

  stopIfCancelled(upload.signal);
  const transport = upload.signal || upload.onProgress ? progressFetch(upload) : undefined;
  const { response, json } = await send(path, { method, headers, body }, UPLOAD_LIMIT_MS, transport).catch((cause: unknown) => {
    // A cancel reaches here worded as a lost connection.
    stopIfCancelled(upload.signal);
    throw cause;
  });
  if (response.ok) return parse(json);

  const problem = problemFrom(json, response.status, fallbackError);
  if (endsSession(problem.status, problem.code)) await clearRefusedToken(token);
  throw problem;
}
