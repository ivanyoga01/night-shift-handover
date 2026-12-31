import express, { type Express } from 'express';
import { apiRouter } from './api/index.js';
import type { ModelClient } from './common/types.js';
import { readConfig, type AppConfig } from './config.js';
import { errorHandler } from './middlewares/error-handler.js';
import { notFound } from './middlewares/not-found.js';
import { page } from './middlewares/page.js';
import { limitRequests } from './middlewares/rate-limit.js';
import { requestContext } from './middlewares/request-context.js';

export const createApp = ({ model, config = readConfig({}) }: { model: ModelClient; config?: AppConfig }): Express => {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  // First, so that frequent checks by the host are not logged or limited.
  app.get('/health', (_req, res) => { res.json({ status: 'ok' }); });
  app.use(requestContext);
  app.use(page());
  // Before the body is read, so that rejected and oversized requests count too.
  app.use('/handover', limitRequests(config.rateLimit));
  app.use(express.json({ limit: '1mb' }));
  app.use(apiRouter(model));
  app.use(notFound);
  app.use(errorHandler);
  return app;
};
