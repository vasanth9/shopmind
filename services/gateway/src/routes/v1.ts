import { Router } from 'express';
import { z } from 'zod';
import { validateRequest } from '../middleware/validateRequest.js';

export interface V1RouterOptions {
  serviceName: string;
}

const echoBodySchema = z.object({
  message: z.string().min(1).max(200),
});

export function createV1Router(options: V1RouterOptions): Router {
  const { serviceName } = options;
  const router = Router();

  router.get('/ping', (req, res) => {
    res.status(200).json({
      ok: true,
      service: serviceName,
      version: 'v1',
      requestId: req.requestId,
    });
  });

  router.post('/echo', validateRequest({ body: echoBodySchema }), (req, res) => {
    const body = req.body as z.infer<typeof echoBodySchema>;
    res.status(200).json({
      echoed: body,
      requestId: req.requestId,
    });
  });

  return router;
}
