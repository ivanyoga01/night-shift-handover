import { rateLimit } from 'express-rate-limit';
import { HttpError } from '../common/http-error.js';
import type { AppConfig } from '../config.js';

/** Counts per req.ip, which Express reads from the entry that the known proxy added. */
export const limitRequests = ({ windowMs, max }: AppConfig['rateLimit']) => rateLimit({
  windowMs,
  limit: max,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Without a proxy the header is ignored on purpose, so its presence is not a mistake to report.
  // A limit of 0 is only possible in the local start command that shows the 429 response.
  validate: { xForwardedForHeader: false, limit: false },
  handler: (_req, _res, next) => next(new HttpError('Too many requests in a short time. The Retry-After header gives the seconds to wait.', 429, 'RATE_LIMITED', { retry: 'later' })),
});
