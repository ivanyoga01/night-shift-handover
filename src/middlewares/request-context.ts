import { randomUUID } from 'node:crypto';
import type { RequestHandler, Response } from 'express';
import type { Trace } from '../common/trace.js';
import { logger } from '../logger.js';

export interface RequestContext {
  requestId: string;
  startedAt: number;
  trace: Trace;
}

const ROUTES = new Set(['/', '/app.js', '/style.css', '/sample/events.json', '/sample/night-logs.md', '/handover']);

export const contextOf = (res: Response): RequestContext => res.locals.context as RequestContext;
export const elapsed = (since: number): number => Math.round(performance.now() - since);

export const requestContext: RequestHandler = (req, res, next) => {
  // Always a new ID: one from the caller could be forged or carry text into the logs.
  const context: RequestContext = { requestId: randomUUID(), startedAt: performance.now(), trace: {} };
  res.locals.context = context;
  res.setHeader('X-Request-Id', context.requestId);

  const path = req.originalUrl.split('?')[0]!;
  const forwarded = req.headers['x-forwarded-for'];
  const line = () => ({
    requestId: context.requestId, method: req.method,
    // An unknown path can hold anything, so it is not logged.
    route: ROUTES.has(path) ? path : 'unmatched',
    status: res.statusCode, durationMs: elapsed(context.startedAt),
    // Only the count. It shows how many proxies the host uses, which TRUST_PROXY_HOPS must match.
    forwardedForCount: forwarded ? String(forwarded).split(',').length : 0,
  });
  res.on('finish', () => logger.info('request completed', line()));
  res.on('close', () => { if (!res.writableFinished) logger.warn('request aborted by the caller', line()); });
  next();
};
