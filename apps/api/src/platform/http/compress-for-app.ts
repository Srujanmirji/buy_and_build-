import compression from 'compression';

import { isFromApp } from './app-version.js';

/**
 * Sends the phone app its answers compressed. Photos and other files that are
 * already small for their kind are left alone, and so is anything under 1 KB.
 *
 * Only the app, which calls this server directly. The website's calls come
 * through its own server (api-proxy.ts in apps/web), which compresses for the
 * browser: a copy compressed here would reach the browser unpacked but still
 * labelled as packed, and no page could read it.
 */
export const compressForApp = compression({
  filter: (request, response) => isFromApp(request) && compression.filter(request, response),
});
