import type { Logger } from 'pino';

import { serializeError } from './error-serializer.js';

/**
 * Anything long enough to be a phone, Aadhaar or account number, also as typed
 * into an address (%20, +) or in two dotted halves. Other dots are left alone,
 * so version numbers survive.
 */
const LONG_NUMBER = /(?<![\d.])\d{5}\.\d{5}(?![\d.])|\d(?:%20|[\d\s+()-]){8,}\d/g;
/** Tried only where a word starts, so a very long word cannot stall the process. */
const EMAIL = /(?<![^\s@/?&=:'"<>()])[^\s@/?&=:'"<>()]+(?:@|%40)[^\s@/?&=:'"<>()%]+\.[A-Za-z]{2,}/g;
/** Deeper than any error or report goes; also stops a value that holds itself. */
const MAX_DEPTH = 6;
/** How long to wait for the last line to be written before exiting anyway. */
const FLUSH_LIMIT_MS = 1_000;

/** The same value with long numbers and email addresses replaced in every text. */
export function maskPersonal(value: unknown, depth = 0): unknown {
  if (typeof value === 'string')
    return value.replace(EMAIL, '[email]').replace(LONG_NUMBER, '[number]');
  if (typeof value !== 'object' || value === null) return value;
  if (depth >= MAX_DEPTH) return '[nested]';
  if (Array.isArray(value)) return value.map((item) => maskPersonal(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, maskPersonal(item, depth + 1)]),
  );
}

/** Names the commit this copy runs on every line. Railway sets the variable itself. */
export function withVersion(logger: Logger, env: NodeJS.ProcessEnv = process.env): Logger {
  return logger.child({ version: env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 12) });
}

/**
 * Writes an error nothing else caught as one log line, then exits with a
 * failure so the process is started again.
 */
export function logCrashes(
  logger: Pick<Logger, 'fatal' | 'flush'>,
  events: Pick<NodeJS.EventEmitter, 'on'> = process,
  exit: (code: number) => void = (code) => process.exit(code),
): void {
  let isExiting = false;
  for (const event of ['uncaughtException', 'unhandledRejection']) {
    events.on(event, (reason: unknown) => {
      if (isExiting) return;
      isExiting = true;
      // Only an Error's or a string's own words: any other value could be a record.
      const error =
        reason instanceof Error
          ? reason
          : new Error(
              typeof reason === 'string' ? reason : 'A value that is not an Error was thrown',
            );
      logger.fatal({ err: maskPersonal(serializeError(error)), event }, 'crashed; exiting');
      setTimeout(() => exit(1), FLUSH_LIMIT_MS);
      logger.flush(() => exit(1));
    });
  }
}
