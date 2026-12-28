import 'dotenv/config';
import { createLogger } from '@shopmind/shared';
import { loadEnv } from './config/env.js';
import { createDependencyClients } from './clients/dependencies.js';
import { createApp } from './app.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function main(): void {
  const env = loadEnv();
  const logger = createLogger(env.SERVICE_NAME, { level: env.LOG_LEVEL });

  const clients = createDependencyClients({
    postgresUrl: env.POSTGRES_URL,
    redisUrl: env.REDIS_URL,
    mongoUrl: env.MONGO_URL,
    timeoutMs: env.READINESS_TIMEOUT_MS,
    logger,
  });

  const app = createApp({
    serviceName: env.SERVICE_NAME,
    corsOrigin: env.CORS_ORIGIN,
    logger,
    readinessChecker: clients.checkReadiness,
  });

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Gateway server listening');
  });

  let shuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    const forceExitTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref();

    server.close((closeErr) => {
      if (closeErr) {
        logger.error({ err: closeErr }, 'Error closing HTTP server');
      }

      void clients
        .close()
        .then(() => {
          logger.info('All dependency clients closed; exiting cleanly');
          clearTimeout(forceExitTimer);
          process.exit(closeErr ? 1 : 0);
        })
        .catch((err: unknown) => {
          logger.error({ err }, 'Unexpected error while closing dependency clients');
          clearTimeout(forceExitTimer);
          process.exit(1);
        });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
