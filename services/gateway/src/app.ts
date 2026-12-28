import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { createLogger, type Logger } from '@shopmind/shared';
import type { ReadinessChecker } from './clients/dependencies.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { createHealthRouter } from './routes/health.js';
import { createV1Router } from './routes/v1.js';

export interface CreateAppOptions {
  serviceName?: string;
  corsOrigin?: string;
  logger?: Logger;
  readinessChecker: ReadinessChecker;
}

export function createApp(options: CreateAppOptions): Express {
  const serviceName = options.serviceName ?? 'gateway';
  const logger = options.logger ?? createLogger(serviceName);
  const app = express();

  app.disable('x-powered-by');

  // 1. Security headers & CORS
  app.use(helmet());
  app.use(
    cors({
      origin:
        options.corsOrigin === '*' || !options.corsOrigin ? true : options.corsOrigin.split(','),
    }),
  );

  // 2. Request ID propagation + AsyncLocalStorage context
  app.use(requestIdMiddleware);

  // 3. Structured HTTP request logging
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as express.Request).requestId,
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      customSuccessMessage: (req, res) =>
        `${req.method} ${req.url} completed with ${res.statusCode}`,
      customErrorMessage: (req, res) => `${req.method} ${req.url} failed with ${res.statusCode}`,
      serializers: {
        req: (req) => ({
          method: req.method,
          url: req.url,
          requestId: req.id,
        }),
        res: (res) => ({
          statusCode: res.statusCode,
        }),
      },
    }),
  );

  // 4. Body parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // 5. Health & Readiness probes (outside /api/v1)
  app.use(
    createHealthRouter({
      serviceName,
      readinessChecker: options.readinessChecker,
    }),
  );

  // 6. Versioned API router
  app.use('/api/v1', createV1Router({ serviceName }));

  // 7. 404 Not Found middleware
  app.use(notFoundHandler);

  // 8. Centralized RFC 7807 Error Handler
  app.use(createErrorHandler(logger));

  return app;
}
