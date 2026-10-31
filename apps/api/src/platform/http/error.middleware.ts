import type { Problem } from '@buybuild/contracts/types';
import type { ErrorRequestHandler, Response } from 'express';
import type { Logger } from 'pino';

import { AppError, BadRequestError, ServiceUnavailableError, TooManyRequestsError } from './app-error.js';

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

function getRequestId(response: Response): string | undefined {
  const value = response.getHeader('x-request-id');

  return typeof value === 'string' ? value : undefined;
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }

    const requestId = getRequestId(response);

    const appError =
      error instanceof AppError
        ? error
        : error instanceof SyntaxError &&
            'status' in error &&
            error.status === 400 &&
            'body' in error
          ? new BadRequestError('INVALID_JSON', 'Request body must be valid JSON')
          : isDatabaseUnreachable(error)
            ? new ServiceUnavailableError(
                'SERVICE_UNAVAILABLE',
                'The service is temporarily unavailable. Please try again in a few minutes.',
                { cause: error },
              )
            : undefined;

    if (appError) {
      if (appError instanceof TooManyRequestsError && appError.retryAfterSeconds !== undefined) {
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
        logger.warn(logContext, 'request rejected');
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
