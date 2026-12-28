import { Router } from 'express';
import type { ReadinessChecker } from '../clients/dependencies.js';

export interface HealthRouterOptions {
  serviceName: string;
  readinessChecker: ReadinessChecker;
}

export function createHealthRouter(options: HealthRouterOptions): Router {
  const { serviceName, readinessChecker } = options;
  const router = Router();

  router.get('/healthz', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: serviceName,
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/readyz', async (_req, res, next) => {
    try {
      const dependencies = await readinessChecker();
      const allUp = Object.values(dependencies).every((dep) => dep.status === 'up');

      res.status(allUp ? 200 : 503).json({
        status: allUp ? 'ready' : 'not_ready',
        service: serviceName,
        dependencies,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
