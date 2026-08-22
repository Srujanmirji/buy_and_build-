export abstract class AppError extends Error {
  protected constructor(
    readonly statusCode: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
    options?: ErrorOptions,
  ) {
    super(detail ?? title, options);
    this.name = new.target.name;
  }
}

export class BadRequestError extends AppError {
  constructor(code: string, detail?: string) {
    super(400, code, 'Bad Request', detail);
  }
}

export class UnauthorizedError extends AppError {
  constructor(code: string, detail?: string) {
    super(401, code, 'Unauthorized', detail);
  }
}

export class NotFoundError extends AppError {
  // `code` is second so the existing single-argument callers keep working while
  // newer resource-specific cases can still give clients something stable to
  // branch on.
  constructor(detail?: string, code = 'ROUTE_NOT_FOUND') {
    super(404, code, 'Not Found', detail);
  }
}

export class ForbiddenError extends AppError {
  constructor(code: string, detail?: string) {
    super(403, code, 'Forbidden', detail);
  }
}

export class ConflictError extends AppError {
  constructor(code: string, detail?: string) {
    super(409, code, 'Conflict', detail);
  }
}

/**
 * The payment did not check out.
 *
 * 402 rather than 400: the request was well formed, and the thing that failed
 * was the money, not the syntax. It reads correctly in a log when someone is
 * working out whether a customer was charged.
 */
export class PaymentRequiredError extends AppError {
  constructor(code: string, detail?: string) {
    super(402, code, 'Payment Required', detail);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    code: string,
    detail?: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(429, code, 'Too Many Requests', detail);
  }
}

export class UpstreamServiceError extends AppError {
  constructor(code: string, detail?: string, options?: ErrorOptions) {
    super(502, code, 'Bad Gateway', detail, options);
  }
}
