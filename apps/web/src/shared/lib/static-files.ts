import type { ServerResponse } from 'node:http';
import { createRequire } from 'node:module';

interface StaticOptions {
  maxAge?: string;
  immutable?: boolean;
  setHeaders?: (response: ServerResponse) => void;
}

/** The part of express used here: what react-router-serve sends the files in build/client with. */
interface Express {
  static: (root: string, options?: StaticOptions) => unknown;
}

/** The server's own copy of express, found from its package and not from ours. */
export function serverExpress(): Express {
  const require = createRequire(import.meta.url);
  return createRequire(require.resolve('@react-router/serve/package.json'))('express') as Express;
}

/**
 * Sends `headers` with every file the web server hands out itself. Those never
 * reach entry.server.tsx.
 *
 * react-router-serve has no setting for it. It loads our build before it asks
 * express for its file handlers, so replacing the function that makes them is
 * enough, as with the access log (access-log.ts).
 */
export function sendWithStaticFiles(headers: Record<string, string>): void {
  const express = serverExpress();
  const makeHandler = express.static;
  express.static = (root, options) =>
    makeHandler(root, {
      ...options,
      setHeaders: (response) => {
        for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
      },
    });
}
