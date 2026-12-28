export interface FieldError {
  field: string;
  message: string;
}

export interface AppErrorOptions {
  status: number;
  type: string;
  title: string;
  detail: string;
  code: string;
  errors?: FieldError[];
  isOperational?: boolean;
  cause?: unknown;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId?: string;
  code?: string;
  errors?: FieldError[];
}

const PROBLEM_TYPE_BASE = 'https://shopmind.dev/errors';

export class AppError extends Error {
  public readonly status: number;
  public readonly type: string;
  public readonly title: string;
  public readonly detail: string;
  public readonly code: string;
  public readonly errors?: FieldError[];
  public readonly isOperational: boolean;

  constructor(options: AppErrorOptions) {
    super(options.detail, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.status = options.status;
    this.type = options.type;
    this.title = options.title;
    this.detail = options.detail;
    this.code = options.code;
    this.errors = options.errors;
    this.isOperational = options.isOperational ?? true;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(
    detail = 'One or more request fields are invalid.',
    errors?: FieldError[],
    code = 'VALIDATION_ERROR',
  ) {
    super({
      status: 400,
      type: `${PROBLEM_TYPE_BASE}/validation-error`,
      title: 'Validation Failed',
      detail,
      code,
      errors,
    });
  }
}

export class UnauthorizedError extends AppError {
  constructor(detail = 'Authentication is required.', code = 'UNAUTHORIZED') {
    super({
      status: 401,
      type: `${PROBLEM_TYPE_BASE}/unauthorized`,
      title: 'Unauthorized',
      detail,
      code,
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to perform this action.', code = 'FORBIDDEN') {
    super({
      status: 403,
      type: `${PROBLEM_TYPE_BASE}/forbidden`,
      title: 'Forbidden',
      detail,
      code,
    });
  }
}

export class NotFoundError extends AppError {
  constructor(detail = 'The requested resource was not found.', code = 'NOT_FOUND') {
    super({
      status: 404,
      type: `${PROBLEM_TYPE_BASE}/not-found`,
      title: 'Not Found',
      detail,
      code,
    });
  }
}

export class ConflictError extends AppError {
  constructor(detail = 'The request conflicts with the current state.', code = 'CONFLICT') {
    super({
      status: 409,
      type: `${PROBLEM_TYPE_BASE}/conflict`,
      title: 'Conflict',
      detail,
      code,
    });
  }
}

export class RateLimitError extends AppError {
  constructor(detail = 'Too many requests. Please try again later.', code = 'RATE_LIMITED') {
    super({
      status: 429,
      type: `${PROBLEM_TYPE_BASE}/rate-limit`,
      title: 'Too Many Requests',
      detail,
      code,
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    detail = 'The service is temporarily unavailable.',
    code = 'SERVICE_UNAVAILABLE',
    cause?: unknown,
  ) {
    super({
      status: 503,
      type: `${PROBLEM_TYPE_BASE}/service-unavailable`,
      title: 'Service Unavailable',
      detail,
      code,
      cause,
    });
  }
}

export function toProblemDetails(
  err: unknown,
  instance: string,
  requestId?: string,
  options?: { exposeInternalDetails?: boolean },
): ProblemDetails {
  const exposeInternal = options?.exposeInternalDetails ?? process.env.NODE_ENV !== 'production';

  if (err instanceof AppError) {
    const problem: ProblemDetails = {
      type: err.type,
      title: err.title,
      status: err.status,
      detail: err.detail,
      instance,
    };

    if (requestId) {
      problem.requestId = requestId;
    }

    if (err.errors && err.errors.length > 0) {
      problem.errors = err.errors;
    }

    return problem;
  }

  const detail =
    exposeInternal && err instanceof Error
      ? err.message
      : 'An unexpected error occurred while processing the request.';

  const problem: ProblemDetails = {
    type: `${PROBLEM_TYPE_BASE}/internal-error`,
    title: 'Internal Server Error',
    status: 500,
    detail,
    instance,
  };

  if (requestId) {
    problem.requestId = requestId;
  }

  return problem;
}
