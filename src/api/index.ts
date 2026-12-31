import { Router } from 'express';
import type { ModelClient } from '../common/types.js';
import { handoverRouter } from './handover/index.js';

export const apiRouter = (model: ModelClient): Router => {
  const router = Router();
  router.use('/handover', handoverRouter(model));
  return router;
};
