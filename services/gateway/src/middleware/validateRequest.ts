import type { RequestHandler } from 'express';
import type { AnyZodObject, ZodTypeAny } from 'zod';
import { ValidationError, type FieldError } from '@shopmind/shared';

export interface RequestValidationSchemas {
  body?: ZodTypeAny;
  query?: AnyZodObject | ZodTypeAny;
  params?: AnyZodObject | ZodTypeAny;
}

export function validateRequest(schemas: RequestValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    const fieldErrors: FieldError[] = [];

    const targets = ['params', 'query', 'body'] as const;
    for (const target of targets) {
      const schema = schemas[target];
      if (!schema) {
        continue;
      }

      const result = schema.safeParse(req[target]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          const suffix = issue.path.length > 0 ? `.${issue.path.join('.')}` : '';
          fieldErrors.push({
            field: `${target}${suffix}`,
            message: issue.message,
          });
        }
      } else {
        req[target] = result.data;
      }
    }

    if (fieldErrors.length > 0) {
      next(new ValidationError('One or more request fields are invalid.', fieldErrors));
      return;
    }

    next();
  };
}
