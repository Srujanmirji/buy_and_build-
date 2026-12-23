import type { Pool } from 'pg';
import type { Logger } from 'pino';

/**
 * Keeps the API running when Postgres drops a connection: Node ends the
 * process on an 'error' event nobody listens to. The pool already discards the
 * broken connection and opens another for the next query.
 *
 * Both listeners are needed. The pool reports only idle connections; one
 * checked out for a transaction reports to nobody but itself.
 */
export function logLostConnections(pool: Pool, logger: Logger): void {
  // Not the error itself: pg-pool hangs the client on it, with the connection settings.
  const log = (error: Error & { code?: string }) =>
    logger.error({ code: error.code, reason: error.message }, 'database connection lost');
  pool.on('error', log);
  pool.on('connect', (client) => client.on('error', log));
}
