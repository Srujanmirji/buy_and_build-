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
  constructor(detail?: string) {
    super(404, 'ROUTE_NOT_FOUND', 'Not Found', detail);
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
