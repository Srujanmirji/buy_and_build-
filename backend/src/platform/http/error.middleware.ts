import type { Problem } from '@buybuild/contracts/types';
import type { ErrorRequestHandler, Response } from 'express';
import type { Logger } from 'pino';

import { AppError, BadRequestError, TooManyRequestsError } from './app-error.js';

const INTERNAL_ERROR_CODE = 'INTERNAL_ERROR';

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
