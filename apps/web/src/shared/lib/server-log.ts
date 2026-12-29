import { randomUUID } from 'node:crypto';

/** The API accepts ids up to this length and replaces longer ones. */
const MAX_REQUEST_ID_LENGTH = 128;

const ids = new WeakMap<Request, string>();

/**
 * The id that ties this request's web log lines to the API's.
 *
 * One supplied by the caller is kept, so a chain of hops shares one id; the
 * API keeps it too. The same Request always gets the same id, so a loader
 * error and the render that follows it log one id between them.
 */
export function requestIdOf(request: Request): string {
  const known = ids.get(request);
  if (known !== undefined) return known;

  const supplied = request.headers.get('x-request-id')?.trim();
  const id = supplied && supplied.length <= MAX_REQUEST_ID_LENGTH ? supplied : randomUUID();
  ids.set(request, id);
  return id;
}

/**
 * One JSON line on stderr for a server error, shaped like the API's pino
 * lines (`level` 50 is pino's error), so one query finds both by request id.
 */
export function logServerError(
  msg: string,
  request: Request,
  error: unknown,
  statusCode?: number,
): void {
  const { pathname } = new URL(request.url);
  const err =
    error instanceof Error
      ? { type: error.name, message: error.message, stack: error.stack }
      : { message: String(error) };

  process.stderr.write(
    `${JSON.stringify({
      level: 50,
      time: Date.now(),
      msg,
      requestId: requestIdOf(request),
      method: request.method,
      path: pathname,
      statusCode,
      version: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 12),
      err,
    })}\n`,
  );
}
