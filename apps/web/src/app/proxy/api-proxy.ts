import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { apiUrl, UNANSWERED_MESSAGE, VIDEO_FINISH } from '@/shared/api/api-origin';
import { logServerError, requestIdOf } from '@/shared/lib/server-log';

/** Describe a connection between two hops, not the message; never forwarded. */
const HOP_BY_HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade'];

/** Longer than any API answer should take, so only a hung API reaches it. */
const UPSTREAM_TIMEOUT_MS = 30_000;

/**
 * The limit covers sending the body too, and an 8 MB photo on a weak mobile
 * connection takes minutes. Under the five minutes Node gives a whole request.
 */
const UPLOAD_TIMEOUT_MS = 4 * 60_000;

/** A file sent as itself: photos, papers, and video whole or in pieces. */
const FILE_BODY = /^(?:(?:image|audio|video)\/|application\/(?:pdf|octet-stream)\b)/i;

/** Staff searches: a POST only so that what was typed stays out of the address. */
const READ_BY_POST = /^\/v1\/admin\/[\w-]+\/search$/;

/**
 * Forward `/v1/*` to the API, unchanged.
 *
 * The browser talks to this origin so the session cookie is first-party and
 * `connect-src 'self'` holds. Everything the API needs to know about the
 * visitor — cookies, and X-Real-IP, which Railway's edge sets and the API
 * trusts for rate limits — is in the request headers and passes straight
 * through.
 */
async function forward({ request }: LoaderFunctionArgs | ActionFunctionArgs): Promise<Response> {
  const { pathname, search } = new URL(request.url);

  const headers = new Headers(request.headers);
  for (const name of [...HOP_BY_HOP, 'host', 'content-length']) headers.delete(name);
  // Let the API answer uncompressed; this server compresses for the browser.
  // Said out loud: left out, fetch asks for gzip itself, and unpacks the body
  // while the header still says it is packed.
  headers.set('accept-encoding', 'identity');
  // The API logs under this id and echoes it back, so a failure here and the
  // API's line for the same call can be found together.
  const requestId = requestIdOf(request);
  headers.set('x-request-id', requestId);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  // Given If-None-Match alone, fetch adds `Cache-Control: no-cache`, and the API
  // then sends the whole answer again. Saying max-age=0 keeps the 304. Only for
  // public reads: those that carry no sign-in.
  const isPublicRead = !hasBody && !headers.has('cookie') && !headers.has('authorization');
  if (isPublicRead && headers.has('if-none-match') && !headers.has('cache-control')) {
    headers.set('cache-control', 'max-age=0');
  }
  const isUpload = hasBody && FILE_BODY.test(request.headers.get('content-type') ?? '');
  const isSlow = isUpload || (request.method === 'POST' && VIDEO_FINISH.test(pathname));
  const timeoutMs = isSlow ? UPLOAD_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS;

  // Only a change needs a sentence of its own: it may have gone through. For a
  // read, the page's own words about what did not load say more.
  const isChange = hasBody && !READ_BY_POST.test(pathname);
  const unanswered = (status: 502 | 504, title: string) =>
    Response.json(
      { type: 'about:blank', title, status, detail: isChange ? UNANSWERED_MESSAGE : undefined },
      {
        status,
        headers: { 'Content-Type': 'application/problem+json', 'x-request-id': requestId },
      },
    );

  let upstream: Response;
  try {
    upstream = await fetch(apiUrl(pathname + search), {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      // Required by Node's fetch to send a streamed body.
      ...(hasBody ? { duplex: 'half' } : {}),
      // A redirect is for the browser to follow, not for us.
      redirect: 'manual',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      logServerError('API proxy timed out', request, error, 504);
      return unanswered(504, 'Gateway Timeout');
    }
    logServerError('API proxy failed', request, error, 502);
    return unanswered(502, 'Bad Gateway');
  }

  const responseHeaders = new Headers(upstream.headers);
  for (const name of HOP_BY_HOP) responseHeaders.delete(name);

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export const loader = forward;
export const action = forward;
