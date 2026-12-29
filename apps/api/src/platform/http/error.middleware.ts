import type { Problem } from '@buybuild/contracts/types';
import type { ErrorRequestHandler, Response } from 'express';
import type { Logger } from 'pino';

import {
  AppError,
  BadRequestError,
  PayloadTooLargeError,
  ServiceUnavailableError,
  TooManyRequestsError,
  UnauthorizedError,
} from './app-error.js';

const INTERNAL_ERROR_CODE = 'INTERNAL_ERROR';

/** Socket-level failures: the database host never answered, or hung up. */
const CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'EHOSTUNREACH',
]);

/** Postgres saying it will not serve: shutting down, or not up yet. */
const UNAVAILABLE_SQLSTATES = new Set(['57P01', '57P02', '57P03']);

/**
 * Whether a failure means the database could not be reached at all, as
 * opposed to a query that reached it and was wrong.
 *
 * Drizzle wraps the driver's error, so the evidence is somewhere down the
 * cause chain. Class 08 is Postgres's own "connection exception".
 */
function isDatabaseUnreachable(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const code = 'code' in current && typeof current.code === 'string' ? current.code : undefined;
    if (code && (CONNECTION_ERROR_CODES.has(code) || UNAVAILABLE_SQLSTATES.has(code) || code.startsWith('08'))) {
      return true;
    }
    if (/connection terminated|timeout exceeded when trying to connect/i.test(current.message)) return true;
    current = current.cause;
  }
  return false;
}

/**
 * Whether a database statement or a call to another service ran out of time.
 * 57014 is Postgres cancelling a statement; TimeoutError is AbortSignal.timeout.
 */
function isTimedOut(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current.name === 'TimeoutError' || ('code' in current && current.code === '57014')) return true;
    current = current.cause;
  }
  return false;
}

/** The 503 for a failure that is the service's and not a bug, or nothing. */
function unavailable(error: unknown, method: string): AppError | undefined {
  if (isDatabaseUnreachable(error)) {
    return new ServiceUnavailableError(
      'SERVICE_UNAVAILABLE',
      'The service is temporarily unavailable. Please try again in a few minutes.',
      { cause: error },
    );
  }
  if (!isTimedOut(error)) return undefined;
  // A change may have been made before the time ran out.
  return new ServiceUnavailableError(
    'TIMED_OUT',
    method === 'GET' || method === 'HEAD'
      ? 'This is taking too long. Please try again in a minute.'
      : 'This took too long to answer. Check whether it went through before you try again.',
    { cause: error },
  );
}

/**
 * A request Express itself refused before any route saw it: a body too large
 * or undecodable, or an address with a bad percent sign.
 *
 * `expose` is how Express's body parser marks a message meant for the caller.
 * A `status` alone is not enough: errors from other services carry one too,
 * and those are not the caller's fault.
 */
function refusedRequest(error: unknown): AppError | undefined {
  if (!(error instanceof Error) || !('status' in error) || typeof error.status !== 'number') {
    return undefined;
  }
  const isOurs = error instanceof URIError || ('expose' in error && error.expose === true);
  if (!isOurs || error.status < 400 || error.status >= 500) return undefined;

  if (error.status === 413) {
    return new PayloadTooLargeError(
      'PAYLOAD_TOO_LARGE',
      'That is too large to send. Shorten the text or choose a smaller file, and try again.',
    );
  }
  if (error instanceof SyntaxError) {
    return new BadRequestError('INVALID_JSON', 'Request body must be valid JSON');
  }
  return new BadRequestError('INVALID_REQUEST', 'That request could not be read');
}

function getRequestId(response: Response): string | undefined {
  const value = response.getHeader('x-request-id');

  return typeof value === 'string' ? value : undefined;
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, request, response, _next) => {
    const requestId = getRequestId(response);

    // Part of the answer has gone out, so there is no taking it back: cut the
    // connection, and the client can tell the answer is not whole.
    if (response.headersSent) {
      logger.error(
        { err: error, method: request.method, path: request.path, requestId },
        'response failed part-way',
      );
      response.destroy();
      return;
    }

    const appError =
      error instanceof AppError
        ? error
        : (refusedRequest(error) ?? unavailable(error, request.method));

    if (appError) {
      response.locals.errorCode = appError.code;
      if (appError instanceof TooManyRequestsError) {
        response.setHeader('retry-after', appError.retryAfterSeconds);
      }

      const logContext = {
        code: appError.code,
        method: request.method,
        path: request.path,
        requestId,
        statusCode: appError.statusCode,
      };

      if (appError.statusCode >= 500) {
        logger.error({ ...logContext, err: appError }, 'request failed');
      } else {
        const reason =
          appError instanceof UnauthorizedError && appError.cause instanceof Error
            ? { reason: appError.cause.message }
            : {};
        logger.warn({ ...logContext, ...reason }, 'request rejected');
      }

      const problem: Problem = {
        code: appError.code,
        detail: appError.detail,
        requestId,
        status: appError.statusCode,
        title: appError.title,
        type: 'about:blank',
      };

      response.status(appError.statusCode).type('application/problem+json').json(problem);
      return;
    }

    logger.error(
      {
        err: error,
        method: request.method,
        path: request.path,
        requestId,
        statusCode: 500,
      },
      'unhandled request error',
    );

    const problem: Problem = {
      code: INTERNAL_ERROR_CODE,
      requestId,
      status: 500,
      title: 'Internal Server Error',
      type: 'about:blank',
    };

    response.status(500).type('application/problem+json').json(problem);
  };
}
