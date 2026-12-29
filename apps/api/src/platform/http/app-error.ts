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
  /** `cause` is for our log only: its message is logged, so it must hold nothing private. */
  constructor(code: string, detail?: string, options?: ErrorOptions) {
    super(401, code, 'Unauthorized', detail, options);
  }
}

export class NotFoundError extends AppError {
  // `code` first, like every sibling above. It used to be second so one
  // single-argument caller could stay short, and eight of the fourteen call
  // sites then passed the arguments in sibling order — sending users the
  // machine code as their message and clients the prose as their code.
  constructor(code: string, detail?: string) {
    super(404, code, 'Not Found', detail);
  }
}

export class ForbiddenError extends AppError {
  constructor(code: string, detail?: string) {
    super(403, code, 'Forbidden', detail);
  }
}

export class RequestTimeoutError extends AppError {
  constructor(code: string, detail?: string) {
    super(408, code, 'Request Timeout', detail);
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

export class PayloadTooLargeError extends AppError {
  constructor(code: string, detail?: string) {
    super(413, code, 'Payload Too Large', detail);
  }
}

export class UpgradeRequiredError extends AppError {
  constructor(code: string, detail?: string) {
    super(426, code, 'Upgrade Required', detail);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    code: string,
    detail: string,
    /** Sent as Retry-After, in whole seconds. */
    readonly retryAfterSeconds: number,
  ) {
    super(429, code, 'Too Many Requests', detail);
  }
}

export class UpstreamServiceError extends AppError {
  constructor(code: string, detail?: string, options?: ErrorOptions) {
    super(502, code, 'Bad Gateway', detail, options);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(code: string, detail?: string, options?: ErrorOptions) {
    super(503, code, 'Service Unavailable', detail, options);
  }
}
