import request from 'supertest';
import { createLogger } from '@shopmind/shared';
import { createApp } from '../src/app.js';
import type { ReadinessChecker, ReadinessReport } from '../src/clients/dependencies.js';

const silentLogger = createLogger('gateway-test', { level: 'silent', pretty: false });

const allUpReport: ReadinessReport = {
  postgres: { status: 'up', latencyMs: 1.2 },
  redis: { status: 'up', latencyMs: 0.8 },
  mongo: { status: 'up', latencyMs: 2.1 },
};

const partialDownReport: ReadinessReport = {
  postgres: { status: 'up', latencyMs: 1.1 },
  redis: { status: 'down', latencyMs: 1500.0 },
  mongo: { status: 'up', latencyMs: 2.3 },
};

function buildApp(readinessChecker: ReadinessChecker = async () => allUpReport) {
  return createApp({
    serviceName: 'gateway',
    logger: silentLogger,
    readinessChecker,
  });
}

describe('ShopMind API Gateway', () => {
  it('GET /healthz returns 200 and includes x-request-id header', async () => {
    const app = buildApp();

    const res = await request(app).get('/healthz');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeDefined();
    expect(typeof res.headers['x-request-id']).toBe('string');
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'gateway',
    });
    expect(typeof res.body.uptimeSeconds).toBe('number');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('preserves incoming x-request-id header and echoes it back', async () => {
    const app = buildApp();
    const incomingId = '550e8400-e29b-41d4-a716-446655440000';

    const res = await request(app).get('/api/v1/ping').set('x-request-id', incomingId);

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe(incomingId);
    expect(res.body).toEqual({
      ok: true,
      service: 'gateway',
      version: 'v1',
      requestId: incomingId,
    });
  });

  it('GET /readyz returns 200 when all dependencies report up', async () => {
    const app = buildApp(async () => allUpReport);

    const res = await request(app).get('/readyz');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ready',
      service: 'gateway',
      dependencies: allUpReport,
    });
  });

  it('GET /readyz returns 503 when any dependency reports down', async () => {
    const app = buildApp(async () => partialDownReport);

    const res = await request(app).get('/readyz');

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({
      status: 'not_ready',
      service: 'gateway',
      dependencies: partialDownReport,
    });
  });

  it('POST /api/v1/echo returns 200 on valid body', async () => {
    const app = buildApp();
    const incomingId = 'req-echo-valid-1';

    const res = await request(app)
      .post('/api/v1/echo')
      .set('x-request-id', incomingId)
      .send({ message: 'Hello ShopMind' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      echoed: { message: 'Hello ShopMind' },
      requestId: incomingId,
    });
  });

  it('POST /api/v1/echo returns 400 RFC 7807 problem+json on invalid body', async () => {
    const app = buildApp();
    const incomingId = 'req-echo-invalid-1';

    const res = await request(app).post('/api/v1/echo').set('x-request-id', incomingId).send({});

    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({
      type: 'https://shopmind.dev/errors/validation-error',
      title: 'Validation Failed',
      status: 400,
      instance: '/api/v1/echo',
      requestId: incomingId,
    });
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'body.message' })]),
    );
  });

  it('unknown route returns 404 RFC 7807 problem+json', async () => {
    const app = buildApp();

    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({
      type: 'https://shopmind.dev/errors/not-found',
      title: 'Not Found',
      status: 404,
      instance: '/api/v1/does-not-exist',
    });
    expect(typeof res.body.requestId).toBe('string');
  });

  it('malformed JSON body returns 400 RFC 7807 problem+json', async () => {
    const app = buildApp();

    const res = await request(app)
      .post('/api/v1/echo')
      .set('Content-Type', 'application/json')
      .send('{"message": "unterminated');

    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({
      type: 'https://shopmind.dev/errors/validation-error',
      title: 'Validation Failed',
      status: 400,
      instance: '/api/v1/echo',
    });
  });
});
