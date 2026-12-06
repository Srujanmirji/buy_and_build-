import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { apiUrl } from '@/shared/api/api-origin';

/** Describe a connection between two hops, not the message; never forwarded. */
const HOP_BY_HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade'];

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
  headers.delete('accept-encoding');

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';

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
      signal: request.signal,
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    // eslint-disable-next-line no-console
    console.error('API proxy failed', error);
    return Response.json(
      { type: 'about:blank', title: 'Bad Gateway', status: 502 },
      { status: 502, headers: { 'Content-Type': 'application/problem+json' } },
    );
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
