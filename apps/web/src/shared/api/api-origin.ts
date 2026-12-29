import type { IncomingMessage } from 'node:http';

/**
 * Where `/v1` is, from wherever the code happens to be running.
 *
 * In the browser it is this origin: the web server forwards `/v1/*` to the API (app/proxy/api-proxy.ts), which
 * keeps the session cookie first-party and `connect-src 'self'` intact. On the
 * server there is no origin to be relative to, so a loader needs the API's own
 * address.
 */
export function apiUrl(path: string): string {
  if (!import.meta.env.SSR) return path;

  const origin =
    process.env.API_ORIGIN ?? (import.meta.env.PROD ? undefined : 'http://localhost:4000');

  if (!origin) {
    throw new Error('API_ORIGIN is not set, so server-side rendering cannot reach the API.');
  }

  return new URL(path, origin).toString();
}

/** Longer than any page's read should take, so only a slow or hung API reaches it. */
const SERVER_TIMEOUT_MS = 8_000;

/** A little past the web server's own limits (app/proxy/api-proxy.ts), so that its answer arrives first. */
const BROWSER_TIMEOUT_MS = 35_000;
const BROWSER_UPLOAD_TIMEOUT_MS = 4.5 * 60_000;

/** Finishing a video reads every stored piece back, which slow storage can stretch past the usual limit. */
export const VIDEO_FINISH = /^\/v1\/listings\/[^/]+\/video\/uploads\/[^/]+\/complete$/;

export const OFFLINE_MESSAGE = 'You seem to be offline. Check your connection and try again.';
/** For a read, which is safe to ask again. */
export const SLOW_MESSAGE = 'This is taking too long. Check your connection and try again.';
/** For a change, which may have arrived. */
export const UNANSWERED_MESSAGE =
  'No answer came back. Check whether it went through before you try again.';

/** Asks the person for a new sign-in. True once they have signed in as themselves. */
type StaffSignInPrompt = () => Promise<boolean>;

let staffSignInPrompt: StaffSignInPrompt | null = null;
/** The prompt on screen, shared by the requests refused while it is there. */
let pendingSignIn: Promise<boolean> | null = null;

/**
 * Says how to ask for a new sign-in, for as long as something can show it.
 * Registered from outside, so that this module needs neither React nor the session.
 */
export function setStaffSignInPrompt(prompt: StaffSignInPrompt): () => void {
  staffSignInPrompt = prompt;
  return () => {
    if (staffSignInPrompt === prompt) staffSignInPrompt = null;
  };
}

/** `isRead` marks a POST that only reads, such as a search, so its failure says to try again. */
type ApiInit = RequestInit & { isRead?: boolean };

/** The abort signal of the visit each set of `visitorHeaders` was made for. */
const visitorSignals = new WeakMap<object, AbortSignal>();

/**
 * `fetch` for the API: every call that a page render can make goes through here.
 *
 * In the browser it has a time limit, and a failure to get an answer is put in
 * words a person can act on (see `browserFetch`). On the server the call ends when the visitor leaves (the caller's
 * signal, or the one behind `visitorHeaders`) or after eight seconds, which
 * answers 503 so the page shows the error screen rather than loading for ever.
 */
export async function apiFetch(path: string, init?: ApiInit): Promise<Response> {
  if (!import.meta.env.SSR) return signedInFetch(path, init);

  const timeout = AbortSignal.timeout(SERVER_TIMEOUT_MS);
  const caller = init?.signal ?? (init?.headers ? visitorSignals.get(init.headers) : undefined);
  try {
    return await fetch(apiUrl(path), {
      ...init,
      signal: caller ? AbortSignal.any([caller, timeout]) : timeout,
    });
  } catch (error) {
    if (caller?.aborted || !(error instanceof DOMException && error.name === 'TimeoutError')) {
      throw error;
    }
    logError('API call timed out', { path: path.split('?')[0], statusCode: 503 });
    return Response.json(
      { type: 'about:blank', title: 'Service Unavailable', status: 503 },
      { status: 503, headers: { 'Content-Type': 'application/problem+json' } },
    );
  }
}

/**
 * A request the API refuses until the person signs in again is sent once more
 * after they have. Otherwise the caller gets the refusal, as it came.
 */
async function signedInFetch(path: string, init?: ApiInit): Promise<Response> {
  const response = await browserFetch(path, init);
  if (response.status !== 403 || !staffSignInPrompt) return response;

  // A copy is read, so the caller can still read the answer.
  const problem = (await response
    .clone()
    .json()
    .catch(() => null)) as { code?: unknown } | null;
  if (problem?.code !== 'STAFF_SIGN_IN_AGAIN') return response;

  pendingSignIn ??= staffSignInPrompt().finally(() => {
    pendingSignIn = null;
  });
  return (await pendingSignIn) ? browserFetch(path, init) : response;
}

/**
 * `fetch` that never waits for ever. What it throws is still a TypeError, as
 * `fetch`'s own is, which is how the app tells "no answer" from a refusal. A
 * caller's own abort passes through untouched.
 */
async function browserFetch(path: string, init?: ApiInit): Promise<Response> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const isRead = init?.isRead || method === 'GET' || method === 'HEAD';
  const body = init?.body;
  const isSlow =
    body instanceof Blob ||
    body instanceof ArrayBuffer ||
    (method === 'POST' && VIDEO_FINISH.test(path.split('?')[0]));

  // By hand, because older iPhones have no AbortSignal.any.
  const controller = new AbortController();
  const caller = init?.signal;
  const follow = () => controller.abort(caller?.reason);
  if (caller?.aborted) follow();
  caller?.addEventListener('abort', follow, { once: true });

  // Read before the call: a connection lost after a change was sent is another matter.
  const wasOffline = navigator.onLine === false;
  let isLate = false;
  const timer = setTimeout(
    () => {
      isLate = true;
      controller.abort();
    },
    isSlow ? BROWSER_UPLOAD_TIMEOUT_MS : BROWSER_TIMEOUT_MS,
  );

  try {
    const response = await fetch(path, { ...init, signal: controller.signal });
    // A file being downloaded may rightly take longer than any limit. The
    // caller's signal is still followed, so it can be stopped.
    if (!response.headers?.get('content-type')?.includes('json')) return response;

    // Read here, under the limit: callers take a body that fails to read as empty.
    const json = await response.arrayBuffer();
    caller?.removeEventListener('abort', follow);
    return new Response(json.byteLength ? json : null, response);
  } catch (error) {
    caller?.removeEventListener('abort', follow);
    if (caller?.aborted) throw error;
    const isSafeToRepeat = isRead || (wasOffline && !isLate);
    const again = isLate ? SLOW_MESSAGE : OFFLINE_MESSAGE;
    throw new TypeError(isSafeToRepeat ? again : UNANSWERED_MESSAGE, { cause: error });
  } finally {
    clearTimeout(timer);
  }
}

/** A server log line, shaped like `logServerError`'s, for where there is no request to name. */
function logError(msg: string, details: Record<string, unknown>): void {
  process.stderr.write(`${JSON.stringify({ level: 50, time: Date.now(), msg, ...details })}\n`);
}

/** The API accepts ids up to this length and replaces longer ones. */
const MAX_REQUEST_ID_LENGTH = 128;

/**
 * Give every incoming request an `x-request-id` before anything reads it.
 * React Router hands loaders a copy of the request, so an id chosen later
 * would differ between a page and the API calls made to render it.
 */
function stampVisits(): void {
  // Asked for this way because this module is also built for the browser.
  process
    .getBuiltinModule('node:diagnostics_channel')
    .subscribe('http.server.request.start', (message) => {
      const { headers } = (message as { request: IncomingMessage }).request;
      const supplied = String(headers['x-request-id'] ?? '').trim();
      if (!supplied || supplied.length > MAX_REQUEST_ID_LENGTH) {
        headers['x-request-id'] = crypto.randomUUID();
      }
    });
}

/**
 * Run once as the server starts. Apart from that it only logs: a wrong guess about the address
 * must not take the site down. Over the API's public address Railway's edge
 * replaces X-Real-IP, and every visitor shares one rate limit.
 */
export function checkApiOrigin(): void {
  stampVisits();
  const origin = process.env.API_ORIGIN;
  if (!origin) {
    logError('API_ORIGIN is not set, so pages cannot be rendered from the API', {});
    return;
  }
  const host = URL.canParse(origin) ? new URL(origin).hostname : '';
  if (host.endsWith('.railway.internal') || host === 'localhost' || host === '127.0.0.1') return;
  logError(
    'API_ORIGIN is not a private address, so all visitors may share one rate limit. See docs/engineering/ENVIRONMENT.md',
    { host },
  );
}

/**
 * The visitor's address and the page's request id, for a loader to send with its own API calls.
 *
 * The API counts requests per address. A loader's call comes from this server,
 * so without this every page rendered here would spend one shared allowance.
 * Railway's edge sets X-Real-IP on the way in, replacing any the visitor sent,
 * and the API trusts it (app/proxy/api-proxy.ts passes it on too).
 *
 * It arrives only when API_ORIGIN is the API's private address. Over its
 * public one the edge replaces the header again, with this server's address,
 * and every visitor is counted as one.
 */
export function visitorHeaders(request: Request): Record<string, string> {
  const address = request.headers.get('x-real-ip');
  const headers: Record<string, string> = address ? { 'x-real-ip': address } : {};
  const requestId = request.headers.get('x-request-id');
  if (requestId) headers['x-request-id'] = requestId;
  visitorSignals.set(headers, request.signal);
  return headers;
}
