import { Pool } from 'pg';
import Redis from 'ioredis';
import { MongoClient } from 'mongodb';
import type { Logger } from '@shopmind/shared';

export interface DependencyCheckResult {
  status: 'up' | 'down';
  latencyMs: number;
}

export interface ReadinessReport {
  postgres: DependencyCheckResult;
  redis: DependencyCheckResult;
  mongo: DependencyCheckResult;
}

export type ReadinessChecker = () => Promise<ReadinessReport>;

export interface DependencyClients {
  checkReadiness: ReadinessChecker;
  close: () => Promise<void>;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} health check timed out after ${timeoutMs}ms`));
        }, timeoutMs);
        timer.unref();
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

async function runCheck(
  name: string,
  fn: () => Promise<unknown>,
  timeoutMs: number,
  logger: Logger,
): Promise<DependencyCheckResult> {
  const startedAt = process.hrtime.bigint();
  try {
    await withTimeout(fn(), timeoutMs, name);
    const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    return { status: 'up', latencyMs: Number(latencyMs.toFixed(2)) };
  } catch (err) {
    const latencyMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.warn(
      { err, dependency: name, latencyMs: Number(latencyMs.toFixed(2)) },
      'Readiness check failed',
    );
    return { status: 'down', latencyMs: Number(latencyMs.toFixed(2)) };
  }
}

export interface CreateDependencyClientsOptions {
  postgresUrl: string;
  redisUrl: string;
  mongoUrl: string;
  timeoutMs: number;
  logger: Logger;
}

export function createDependencyClients(
  options: CreateDependencyClientsOptions,
): DependencyClients {
  const { postgresUrl, redisUrl, mongoUrl, timeoutMs, logger } = options;

  const pgPool = new Pool({
    connectionString: postgresUrl,
    max: 5,
    connectionTimeoutMillis: timeoutMs,
    idleTimeoutMillis: 10_000,
  });

  const redis = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: timeoutMs,
    enableReadyCheck: false,
    retryStrategy: () => null,
  });

  redis.on('error', (err) => {
    logger.debug({ err }, 'Redis client error');
  });

  const mongoClient = new MongoClient(mongoUrl, {
    serverSelectionTimeoutMS: timeoutMs,
    connectTimeoutMS: timeoutMs,
  });
  let mongoConnectPromise: Promise<MongoClient> | null = null;

  const ensureMongoConnected = (): Promise<MongoClient> => {
    if (!mongoConnectPromise) {
      mongoConnectPromise = mongoClient.connect().catch((err) => {
        mongoConnectPromise = null;
        throw err;
      });
    }
    return mongoConnectPromise;
  };

  const checkPostgres = async (): Promise<void> => {
    await pgPool.query('SELECT 1');
  };

  const checkRedis = async (): Promise<void> => {
    if (redis.status === 'wait' || redis.status === 'close' || redis.status === 'end') {
      await redis.connect();
    }
    const response = await redis.ping();
    if (response !== 'PONG') {
      throw new Error(`Unexpected Redis PING response: ${response}`);
    }
  };

  const checkMongo = async (): Promise<void> => {
    const client = await ensureMongoConnected();
    await client.db().command({ ping: 1 });
  };

  const checkReadiness: ReadinessChecker = async (): Promise<ReadinessReport> => {
    const [postgres, redisResult, mongo] = await Promise.all([
      runCheck('postgres', checkPostgres, timeoutMs, logger),
      runCheck('redis', checkRedis, timeoutMs, logger),
      runCheck('mongo', checkMongo, timeoutMs, logger),
    ]);

    return {
      postgres,
      redis: redisResult,
      mongo,
    };
  };

  const close = async (): Promise<void> => {
    const results = await Promise.allSettled([
      pgPool.end(),
      (async () => {
        if (redis.status === 'ready' || redis.status === 'connecting') {
          await redis.quit();
        } else {
          redis.disconnect();
        }
      })(),
      mongoClient.close(),
    ]);

    for (const result of results) {
      if (result.status === 'rejected') {
        logger.warn({ err: result.reason }, 'Error closing dependency client');
      }
    }
  };

  return { checkReadiness, close };
}
