import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';

type Token = (request: IncomingMessage, response: ServerResponse) => string | undefined;
type Line = (
  tokens: Record<string, Token>,
  request: IncomingMessage,
  response: ServerResponse,
) => string;

/** The part of morgan used here: the logger react-router-serve writes its access log with. */
interface Morgan {
  (format: string, options?: { stream: NodeJS.WritableStream }): unknown;
  format(name: string, line: Line): unknown;
}

/** The server's own copy of its logger, found from its package and not from ours. */
export function requestLogger(): Morgan {
  const require = createRequire(import.meta.url);
  return createRequire(require.resolve('@react-router/serve/package.json'))('morgan') as Morgan;
}

/**
 * Makes the web server's access log one JSON line per request, shaped like the
 * API's, so one query by `requestId` reads both.
 *
 * The path only: what follows the `?` is what people type into a search box.
 *
 * react-router-serve logs in morgan's 'tiny' format and has no setting for it.
 * It loads our build before it looks that name up, so redefining the name here
 * is enough.
 */
export function writeAccessLogAsJson(): void {
  requestLogger().format('tiny', (tokens, request, response) => {
    const durationMs = tokens['response-time']?.(request, response);
    return JSON.stringify({
      level: 30,
      time: Date.now(),
      msg: 'request completed',
      requestId: response.getHeader('x-request-id'),
      method: request.method,
      path: tokens.url?.(request, response)?.split('?')[0],
      // Neither is known when the visitor left before the answer began.
      statusCode: response.headersSent ? response.statusCode : undefined,
      durationMs: durationMs === undefined ? undefined : Number(durationMs),
    });
  });
}
