import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../common/http-error.js';
import { logger } from '../logger.js';

const toHttpError = (err: unknown): HttpError => {
  if (err instanceof HttpError) return err;
  const { status, type } = (err ?? {}) as { status?: unknown; type?: unknown };
  if (type === 'entity.parse.failed') return new HttpError('Malformed JSON', 400, 'MALFORMED_JSON');
  if (typeof status === 'number' && status >= 400 && status < 500) return new HttpError('Request rejected', status, 'BAD_REQUEST');
  return new HttpError('Internal error', 500, 'INTERNAL_ERROR');
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const error = toHttpError(err);
  // The original message can quote the request body, so only its class is logged.
  logger.log(error.status >= 500 ? 'error' : 'warn', 'request failed', {
    code: error.code, status: error.status, cause: err instanceof Error ? err.name : typeof err,
  });
  res.status(error.status).json({ error: { code: error.code, message: error.message } });
};
