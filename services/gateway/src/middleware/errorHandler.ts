import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { ValidationError, toProblemDetails, type Logger } from '@shopmind/shared';

export const PROBLEM_JSON_CONTENT_TYPE = 'application/problem+json';

function isMalformedJsonError(err: unknown): boolean {
  if (!(err instanceof SyntaxError)) {
    return false;
  }
  const maybeBodyError = err as SyntaxError & { status?: number; type?: string; body?: unknown };
  return (
    maybeBodyError.type === 'entity.parse.failed' ||
    maybeBodyError.status === 400 ||
    'body' in maybeBodyError
  );
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req, res, _next) => {
    let normalizedError: unknown = err;

    if (isMalformedJsonError(err)) {
      normalizedError = new ValidationError('Request body contains malformed JSON.', [
        { field: 'body', message: 'Invalid JSON syntax' },
      ]);
    } else if (err instanceof ZodError) {
      const fieldErrors = err.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : 'request',
        message: issue.message,
      }));
      normalizedError = new ValidationError('One or more request fields are invalid.', fieldErrors);
    }

    const problem = toProblemDetails(normalizedError, req.originalUrl, req.requestId);

    const logPayload = {
      err: normalizedError,
      status: problem.status,
      requestId: req.requestId,
      method: req.method,
      url: req.originalUrl,
    };

    if (problem.status >= 500) {
      logger.error(logPayload, 'Request failed with server error');
    } else {
      logger.warn(logPayload, 'Request failed with client error');
    }

    res.status(problem.status).type(PROBLEM_JSON_CONTENT_TYPE).json(problem);
  };
}
