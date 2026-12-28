import { z } from 'zod';
import { parseEnv } from '@shopmind/shared';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  SERVICE_NAME: z.string().min(1).default('gateway'),
  CORS_ORIGIN: z.string().default('*'),
  POSTGRES_URL: z
    .string()
    .url()
    .default('postgresql://shopmind:shopmind_dev@localhost:5432/shopmind'),
  MONGO_URL: z.string().url().default('mongodb://localhost:27017/shopmind'),
  REDIS_URL: z.string().url().default('redis://localhost:6379'),
  RABBITMQ_URL: z.string().url().default('amqp://shopmind:shopmind_dev@localhost:5672'),
  READINESS_TIMEOUT_MS: z.coerce.number().int().min(100).max(10000).default(1500),
});

export type GatewayEnv = z.infer<typeof envSchema>;

export function loadEnv(env: NodeJS.ProcessEnv = process.env): GatewayEnv {
  return parseEnv(envSchema, env);
}
