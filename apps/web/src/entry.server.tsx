import { PassThrough } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { createReadableStreamFromReadable } from '@react-router/node';
import { renderToPipeableStream } from 'react-dom/server';
import { ServerRouter } from 'react-router';
import type { EntryContext, HandleDataRequestFunction, HandleErrorFunction } from 'react-router';

import { checkApiOrigin } from '@/shared/api/api-origin';
import { writeAccessLogAsJson } from '@/shared/lib/access-log';
import { isAdminHost } from '@/shared/lib/admin-host';
import { logServerError, requestIdOf } from '@/shared/lib/server-log';
import { sendWithStaticFiles } from '@/shared/lib/static-files';
import { isPrivatePage } from './seo/private-pages';

/** A render that has not finished by now is a failure, not a slow page. */
const ABORT_AFTER_MS = 10_000;

/**
 * The hydration data React Router inlines is a `<script>`, which a strict
 * policy must either allow by nonce or forbid. A nonce per request is the
 * former: no 'unsafe-inline', and nothing but our own script runs.
 *
 * This replaces the static policy that used to live in vercel.json. Two
 * Content-Security-Policy headers are intersected by the browser, so the
 * policy must come from exactly one place.
 *
 * Known trade-off: a shared cache may keep public pages (public-page-cache.ts),
 * and then one render's nonce, in its header and its HTML, is served to every
 * visitor until the cache refreshes. On those copies the nonce is public and
 * script-src gives no more than 'self' plus the hosts listed. That is accepted
 * because React escapes all listing text and nothing renders user HTML; an HTML
 * injection found later would get no help from the nonce there. A hash- or
 * strict-dynamic-based policy is not a drop-in fix, as the inline hydration
 * data differs per page. See docs/engineering/SECURITY.md.
 */
const CASHFREE_SCRIPT = 'https://sdk.cashfree.com';
const CASHFREE_API = 'https://sandbox.cashfree.com https://api.cashfree.com';
const CASHFREE_UI_API = 'https://payments-test.cashfree.com https://payments.cashfree.com';

export function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    // Google Maps serves the map picker's and the listing area map's script and
    // data; its tiles are images, already allowed.
    //
    // Cashfree's checkout: its script, the API it calls, the iframe the popup
    // runs in, and the form it posts into that iframe. Sandbox and production
    // hosts both, because this page does not know which mode the API runs in.
    // Read from the script itself (sdk.cashfree.com/js/v3/cashfree.js).
    `script-src 'self' 'nonce-${nonce}' https://maps.googleapis.com ${CASHFREE_SCRIPT}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    // blob: is a photo, video or voice note just picked, previewed before it uploads.
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    // places.googleapis.com: the listing page's nearby places (Places API, New).
    `connect-src 'self' https://maps.googleapis.com https://places.googleapis.com ${CASHFREE_API} ${CASHFREE_UI_API}`,
    `frame-src 'self' ${CASHFREE_SCRIPT} ${CASHFREE_API}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${CASHFREE_API}`,
  ].join('; ');
}

/** What the documents, the static files and the API's answers (apps/api/src/app.ts) all carry. */
const EVERY_ANSWER_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * What vercel.json used to add to every response. The documents are the
 * responses a browser frames and sniffs; the rest are not worth a second hop.
 */
const SECURITY_HEADERS: Record<string, string> = {
  ...EVERY_ANSWER_HEADERS,
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), payment=(), interest-cohort=()',
};

// Once, as the server loads this module.
if (import.meta.env.PROD) {
  checkApiOrigin();
  writeAccessLogAsJson();
  sendWithStaticFiles(EVERY_ANSWER_HEADERS);
}

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
): Promise<Response> {
  const nonce = randomUUID().replaceAll('-', '');

  return new Promise((resolve, reject) => {
    let didRenderFail = false;

    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} nonce={nonce} />,
      {
        nonce,
        /**
         * Never split a finished Suspense boundary out of place. By default
         * React moves any boundary over ~12 KB into a hidden <div> and swaps it
         * in with an inline script, even when it is complete, so the shell can
         * flush early. We send the whole document at once (below), so that buys
         * nothing, and it left every page's content hidden behind the loading
         * fallback for crawlers and anyone without JavaScript.
         */
        progressiveChunkSize: Number.POSITIVE_INFINITY,
        /**
         * `onAllReady`, not `onShellReady`: a crawler reading the HTML must
         * find the listings in it, and a streamed shell would hand it the
         * fallback instead. These pages are small, so waiting for the whole
         * document costs little.
         */
        onAllReady() {
          const body = new PassThrough();

          responseHeaders.set('Content-Type', 'text/html');
          responseHeaders.set('x-request-id', requestIdOf(request));
          // The admin host also answers for the public pages; search engines
          // should only ever know the main one.
          if (isAdminHost(request.headers.get('host'))) {
            responseHeaders.set('X-Robots-Tag', 'noindex, nofollow');
          } else if (isPrivatePage(routerContext.staticHandlerContext.matches)) {
            // robots.txt leaves these open, or a crawler would never read this.
            responseHeaders.set('X-Robots-Tag', 'noindex');
          }
          if (import.meta.env.PROD) {
            responseHeaders.set('Content-Security-Policy', contentSecurityPolicy(nonce));
            for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
              responseHeaders.set(name, value);
            }
          }

          resolve(
            new Response(createReadableStreamFromReadable(body), {
              headers: responseHeaders,
              status: didRenderFail ? 500 : responseStatusCode,
            }),
          );

          pipe(body);
        },
        onShellError(error: unknown) {
          reject(error instanceof Error ? error : new Error(String(error)));
        },
        onError(error: unknown) {
          didRenderFail = true;
          // A swallowed render error is one nobody ever hears about.
          logServerError('render failed', request, error, 500);
        },
      },
    );

    setTimeout(abort, ABORT_AFTER_MS);
  });
}

/** Moving between pages in the browser asks for data only; its answer carries the id too. */
export const handleDataRequest: HandleDataRequestFunction = (response, { request }) => {
  response.headers.set('x-request-id', requestIdOf(request));
  return response;
};

/**
 * Errors thrown by a loader or action. React Router would print them with
 * console.error; this gives them the request id and path. A request the
 * visitor walked away from is not an error.
 */
export const handleError: HandleErrorFunction = (error, { request }) => {
  if (request.signal.aborted) return;
  logServerError('loader or action failed', request, error);
};
