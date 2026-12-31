import express, { type Express } from 'express';
import { apiRouter } from './api/index.js';
import type { ModelClient } from './common/types.js';
import { errorHandler } from './middlewares/error-handler.js';
import { notFound } from './middlewares/not-found.js';

export const createApp = ({ model }: { model: ModelClient }): Express => {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(apiRouter(model));
  app.use(notFound);
  app.use(errorHandler);
  return app;
};
