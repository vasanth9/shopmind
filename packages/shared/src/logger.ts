import pino, { type Logger, type LoggerOptions } from 'pino';
import { getRequestId } from './context.js';

export interface CreateLoggerOptions {
  level?: string;
  pretty?: boolean;
}

function shouldUsePretty(prettyOption?: boolean): boolean {
  if (typeof prettyOption === 'boolean') {
    return prettyOption;
  }
  return process.env.NODE_ENV === 'development' && process.env.LOG_PRETTY !== 'false';
}

export function createLogger(serviceName: string, options: CreateLoggerOptions = {}): Logger {
  const level = options.level ?? process.env.LOG_LEVEL ?? 'info';

  const loggerOptions: LoggerOptions = {
    level,
    base: {
      service: serviceName,
    },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        'headers.authorization',
        'headers.cookie',
      ],
      censor: '[REDACTED]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    mixin() {
      const requestId = getRequestId();
      return requestId ? { requestId } : {};
    },
  };

  if (shouldUsePretty(options.pretty)) {
    loggerOptions.transport = {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    };
  }

  return pino(loggerOptions);
}

export type { Logger };
