import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../common/http-error.js';
import { logger } from '../logger.js';
import { contextOf, elapsed } from './request-context.js';

const toHttpError = (err: unknown): HttpError => {
  if (err instanceof HttpError) return err;
  const { status, type, name, stack } = (err ?? {}) as { status?: unknown; type?: unknown; name?: unknown; stack?: unknown };
  if (type === 'entity.parse.failed') return new HttpError('The body is not valid JSON.', 400, 'MALFORMED_JSON');
  if (type === 'entity.too.large') return new HttpError('The body is larger than 1 MB.', 413, 'BODY_TOO_LARGE');
  if (typeof status === 'number' && status >= 400 && status < 500) return new HttpError('The request could not be read.', status, 'BAD_REQUEST');
  // The first stack line repeats the message, which can quote input. The frames only hold code locations.
  const frames = typeof stack === 'string' ? stack.split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 5).map((l) => l.trim()).join(' | ') : undefined;
  return new HttpError('Something went wrong in the service. Try again, and report the request ID if it keeps failing.', 500, 'INTERNAL_ERROR', {
    retry: 'now', logDetails: { cause: typeof name === 'string' ? name : 'unknown', frames },
  });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const error = toHttpError(err);
  const { requestId, startedAt, trace } = contextOf(res);
  logger.log(error.status >= 500 ? 'error' : 'warn', 'request failed', {
    requestId, ...trace, status: error.status, code: error.code, retry: error.retry,
    fields: error.fields?.map((f) => f.field), ...error.logDetails, durationMs: elapsed(startedAt),
  });
  return res.status(error.status).json({
    error: { code: error.code, message: error.message, retry: error.retry, ...(error.fields && { fields: error.fields }), requestId },
  });
};
